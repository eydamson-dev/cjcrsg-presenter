import JsonBible from "json-bible"
import { describe, expect, it, vi } from "vitest"
import { findBooks, parsePlace, searchBible, toPlainText } from "./bibleSearch"

const NAMES: { [key: number]: string } = { 1: "Genesis", 7: "Judges", 18: "Job", 29: "Joel", 32: "Jonah", 40: "Matthew", 43: "John", 60: "1 Peter", 62: "1 John", 63: "2 John", 65: "Jude" }
const CHAPTERS: { [key: number]: number } = { 63: 1, 65: 1 }
const TEXTS: { [key: string]: string } = {
    "43.3.3": "Jesus answered, !{Except a man be born again, he cannot see the kingdom of God.}!",
    "43.3.7": "Marvel not that I said unto thee, !{Ye must be born again.}!",
    "43.3.16": "For God so loved the world",
    "60.1.23": "Being born again, not of corruptible seed",
    "1.1.1": "A son was born against all hope",
    "43.3.1": "There was a man of the Pharisees <b>named</b> Nicodemus"
}

async function createBible(names = NAMES) {
    const books = Object.entries(names).map(([number, name]) => ({
        number: Number(number),
        name,
        chapters: Array.from({ length: CHAPTERS[Number(number)] || 5 }, (_, c) => ({
            number: c + 1,
            verses: Array.from({ length: 36 }, (_, v) => ({ number: v + 1, text: TEXTS[`${number}.${c + 1}.${v + 1}`] || `Verse ${v + 1} of ${name} ${c + 1}` }))
        }))
    }))
    // the library keeps what was searched for by the name
    return JsonBible({ name: names[43], metadata: {}, books } as any)
}

const searchBooks = Object.entries(NAMES).map(([number, name]) => ({ number: Number(number), names: [name], abbreviations: Number(number) === 40 ? ["mt"] : [] }))
const found = (text: string, hasChapter = false) => findBooks(searchBooks, text, hasChapter).map((a) => a.names[0])
const groups = async (text: string, options = {}) => (await searchBible(await createBible(), text, options)).groups
const names = (group: { results: { name: string }[] } | undefined) => group?.results.map((a) => a.name)

describe("finding a book", () => {
    it("finds the names that begin with the text", () => {
        expect(found("joh")).toEqual(["John", "1 John", "2 John"])
        expect(found("j")).toEqual(["Judges", "Job", "Joel", "Jonah", "John", "Jude", "1 John", "2 John"])
        expect(found("mt")).toEqual(["Matthew"])
        expect(found("1john")).toEqual(["1 John"])
    })

    it("finds names with letters that are wrong or swapped", () => {
        expect(found("jhon", true)).toEqual(["John", "1 John", "2 John", "Jonah"])
        expect(found("1 jhon")).toEqual(["1 John"])
        expect(found("genisis")).toEqual(["Genesis"])
        expect(found("mathew")).toEqual(["Matthew"])
    })

    it("does not guess when the name is right, or the word is short", () => {
        expect(found("john", true)).toEqual(["John", "1 John", "2 John"])
        expect(found("jab")).toEqual([])
        expect(found("love")).toEqual([])
    })
})

describe("reading a place", () => {
    it("takes the usual ways to write it", () => {
        expect(parsePlace("John 3")).toEqual({ book: "John", parts: [{ chapter: 3 }] })
        expect(parsePlace("John 3 16")).toEqual({ book: "John", parts: [{ chapter: 3, verse: 16 }] })
        expect(parsePlace("1 John 3.16")).toEqual({ book: "1 John", parts: [{ chapter: 3, verse: 16 }] })
        expect(parsePlace("John 3:16–20")).toEqual({ book: "John", parts: [{ chapter: 3, verse: 16, toVerse: 20 }] })
        expect(parsePlace("John 3:7,14,16")?.parts.map((a) => a.verse)).toEqual([7, 14, 16])
        expect(parsePlace("1:1-2:10")).toEqual({ book: "", parts: [{ chapter: 1, verse: 1, toVerse: 10, toChapter: 2 }] })
        expect(parsePlace("John 3:")).toEqual({ book: "John", parts: [{ chapter: 3 }] })
    })

    it("leaves words alone", () => {
        for (const text of ["born again", "John", "40 days", "3 16", "John 3 and more"]) expect(parsePlace(text)).toBeNull()
    })
})

describe("searching", () => {
    it("finds the chapter in the books that are close, each with its first verse", async () => {
        const [books, ...others] = await groups("jhon 3")
        expect(others).toEqual([])
        expect(names(books)).toEqual(["John 3", "1 John 3", "Jonah 3"])
        expect(books.results[0]).toEqual({ refs: [{ book: 43, chapter: 3, verse: 1 }], name: "John 3", text: "There was a man of the Pharisees named Nicodemus" })
    })

    it("takes John for the short name jo, and not a book before it", async () => {
        expect(names((await groups("jo 3 16"))[0])).toEqual(["John 3:16"])
        expect(names((await groups("jo 3"))[0])?.slice(0, 2)).toEqual(["John 3", "Job 3"])
    })

    it("gives a range as one result", async () => {
        const result = await groups("John 3:16-20")
        expect(result).toHaveLength(1)
        expect(result[0].type).toBe("verses")
        expect(result[0].results).toHaveLength(1)
        expect(result[0].results[0].name).toBe("John 3:16-20")
        expect(result[0].results[0].refs.map((a) => a.verse)).toEqual([16, 17, 18, 19, 20])
        expect(result[0].results[0].text).toContain("For God so loved the world Verse 17")
    })

    it("writes verses that do not follow each other, and more than one chapter", async () => {
        expect(names((await groups("John 3 16,7,14"))[0])).toEqual(["John 3:7, 14, 16"])
        expect(names((await groups("John 1:35-2:2", { divider: "," }))[0])).toEqual(["John 1,35-2,2"])
        expect(names((await groups("3:16", { openBook: 43 }))[0])).toEqual(["John 3:16"])
        expect(names((await groups("Jude 5"))[0])).toEqual(["Jude 1:5"])
    })

    it("leaves out a verse that does not exist, and says so when none is left", async () => {
        const bible = await createBible()
        expect((await searchBible(bible, "John 3:35-99")).groups[0].results[0].refs.map((a) => a.verse)).toEqual([35, 36])

        const none = await searchBible(bible, "John 3:99")
        expect(none.missing).toEqual({ type: "verse", name: "John 3", number: 99 })
        expect(none.groups.map((a) => names(a))).toEqual([["John 3"]])

        const noChapter = await searchBible(bible, "John 40")
        expect(noChapter).toMatchObject({ groups: [], missing: { type: "chapter", name: "John", number: 40 } })
    })

    it("finds the verses with the words", async () => {
        const [words, ...others] = await groups("born again")
        expect(others).toEqual([])
        expect(words).toMatchObject({ type: "words", total: 3, isMore: false })
        expect(names(words)).toEqual(["John 3:3", "John 3:7", "1 Peter 1:23"])
        expect(words.results[1].text).toBe("Marvel not that I said unto thee, Ye must be born again.")
    })

    it("finds verses with all the words when they are not together", async () => {
        expect(names((await groups("world loved"))[0])).toEqual(["John 3:16"])
    })

    it("shows at most 50, with the real number", async () => {
        const words = (await groups("verse")).find((a) => a.type === "words")!
        expect(words.results).toHaveLength(50)
        expect(words.total).toBeGreaterThan(1000)
    })

    it("only finds books with one or two letters", async () => {
        const result = await groups("j")
        expect(result.map((a) => a.type)).toEqual(["books"])
        expect(names(result[0])?.[0]).toBe("Judges 1")
    })

    it("finds nothing", async () => {
        expect(await searchBible(await createBible(), "xqzw")).toEqual({ groups: [] })
    })

    it("works with a Bible in another language", async () => {
        const bible = await createBible({ 43: "Juan", 62: "1 Juan" })
        expect(names((await searchBible(bible, "Juan 3")).groups[0])).toEqual(["Juan 3", "1 Juan 3"])
        // the own book names can be found too
        expect(names((await searchBible(bible, "Johannes 3:16", { names: ["Johannes"] })).groups[0])).toEqual(["Johannes 3:16"])
    })

    it("still shows the books when the words can not be looked for", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const bible = await createBible()
        const offline = { ...bible, textSearch: () => Promise.reject(new Error("no internet")) } as any
        const answer = await searchBible(offline, "john", { isOnline: true })
        expect(answer.failed).toBe(true)
        expect(names(answer.groups[0])).toEqual(["John 1", "1 John 1", "2 John 1"])
    })
})

it("takes the notes and markers out of a verse", () => {
    expect(toPlainText("# Title # !{Jesus said:}! *{a note}* <i>Go</i>!<br/>Now")).toBe("Jesus said: Go! Now")
})
