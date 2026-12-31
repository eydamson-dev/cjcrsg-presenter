import JsonBible from "json-bible"
import { describe, expect, it, vi } from "vitest"
import { findBooks, findPlaces, parsePlace, searchBible, toPlainText } from "./bibleSearch"

const NAMES: { [key: number]: string } = {
    1: "Genesis",
    7: "Judges",
    18: "Job",
    29: "Joel",
    32: "Jonah",
    40: "Matthew",
    43: "John",
    60: "1 Peter",
    62: "1 John",
    63: "2 John",
    65: "Jude"
}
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
            verses: Array.from({ length: 36 }, (_, v) => ({
                number: v + 1,
                text: TEXTS[`${number}.${c + 1}.${v + 1}`] || `Verse ${v + 1} of ${name} ${c + 1}`
            }))
        }))
    }))
    // the library keeps what was searched for by the name
    return JsonBible({ name: names[43] || "Bible", metadata: {}, books } as any)
}

const searchBooks = Object.entries(NAMES).map(([number, name]) => ({
    number: Number(number),
    names: [name],
    abbreviations: Number(number) === 40 ? ["mt"] : []
}))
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
        expect(parsePlace("John 3")).toEqual({
            book: "John",
            parts: [{ chapter: 3 }]
        })
        expect(parsePlace("John 3 16")).toEqual({
            book: "John",
            parts: [{ chapter: 3, verse: 16 }]
        })
        expect(parsePlace("1 John 3.16")).toEqual({
            book: "1 John",
            parts: [{ chapter: 3, verse: 16 }]
        })
        expect(parsePlace("John 3:16–20")).toEqual({
            book: "John",
            parts: [{ chapter: 3, verse: 16, toVerse: 20 }]
        })
        expect(parsePlace("John 3:7,14,16")?.parts.map((a) => a.verse)).toEqual([7, 14, 16])
        expect(parsePlace("1:1-2:10")).toEqual({
            book: "",
            parts: [{ chapter: 1, verse: 1, toVerse: 10, toChapter: 2 }]
        })
        expect(parsePlace("John 3:")).toEqual({
            book: "John",
            parts: [{ chapter: 3 }]
        })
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
        expect(books.results[0]).toEqual({
            refs: [{ book: 43, chapter: 3, verse: 1 }],
            name: "John 3",
            text: "There was a man of the Pharisees named Nicodemus"
        })
    })

    it("takes John for the short name jo, and not a book before it", async () => {
        expect(names((await groups("jo 3 16"))[0])).toEqual(["John 3:16"])
        expect(names((await groups("jo 3"))[0])?.slice(0, 2)).toEqual(["John 3", "Job 3"])
    })

    it("finds a book by its name in English or in another Bible", async () => {
        const tagalog = {
            6: "Josue",
            7: "Mga Hukom",
            18: "Job",
            43: "Juan",
            62: "1 Juan",
            65: "Judas"
        }
        const english = {
            6: "Joshua",
            7: "Judges",
            18: "Job",
            43: "John",
            62: "1 John",
            65: "Jude"
        }
        const search = async (own: { [key: number]: string }, other: { [key: number]: string }, text: string) =>
            names(
                (
                    await searchBible(await createBible(own), text, {
                        otherNames: Object.values(other).map((a) => [a])
                    })
                ).groups[0]
            )?.[0]

        expect(await search(tagalog, english, "John 3 16")).toBe("Juan 3:16")
        expect(await search(tagalog, english, "jhon 3 16")).toBe("Juan 3:16")
        expect(await search(tagalog, english, "1 John 3 16")).toBe("1 Juan 3:16")
        expect(await search(tagalog, english, "Joshua 3 16")).toBe("Josue 3:16")
        expect(await search(tagalog, english, "Juan 3 16")).toBe("Juan 3:16")
        expect(await search(english, tagalog, "Juan 3 16")).toBe("John 3:16")
        // both begin like this: the name in the open Bible goes first
        expect(await search(tagalog, english, "jos 3 16")).toBe("Josue 3:16")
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
        expect(noChapter).toMatchObject({
            groups: [],
            missing: { type: "chapter", name: "John", number: 40 }
        })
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
        expect(await searchBible(await createBible(), "xqzw")).toEqual({
            groups: []
        })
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
        const offline = {
            ...bible,
            textSearch: () => Promise.reject(new Error("no internet"))
        } as any
        const answer = await searchBible(offline, "john", { isOnline: true })
        expect(answer.failed).toBe(true)
        expect(names(answer.groups[0])).toEqual(["John 1", "1 John 1", "2 John 1"])
    })
})

it("takes the notes and markers out of a verse", () => {
    expect(toPlainText("# Title # !{Jesus said:}! *{a note}* <i>Go</i>!<br/>Now")).toBe("Jesus said: Go! Now")
})

describe("the places of the AI", () => {
    const place = (book: string, chapter = 3, from = 16, to = from, key = from) => ({
        book,
        chapter,
        from,
        to,
        key,
        note: "",
        source: "" as const,
        part: 0
    })
    const places = async (bible: any, list: ReturnType<typeof place>[], options = {}) => (await findPlaces(bible, list, options)).map((a) => a.name)

    it("have the words of the best verse, and keep their order", async () => {
        const list = [place("John", 3, 15, 17, 16), place("Genesis", 1, 1)]
        const found = await findPlaces(await createBible(), list)
        expect(found.map((a) => [a.name, a.text])).toEqual([
            ["John 3:15-17", "For God so loved the world"],
            ["Genesis 1:1", "A son was born against all hope"]
        ])
        expect(found[0].refs).toEqual([15, 16, 17].map((verse) => ({ book: 43, chapter: 3, verse })))
        expect(found[0].place).toBe(list[0])
    })

    it("are left out when they do not exist, or are there already", async () => {
        const list = [place("John", 77), place("Hesitations"), place("Jhon"), place("John", 3, 80, 90), place("John"), place("John"), place("Luke")]
        expect(await places(await createBible(), list)).toEqual(["John 3:16"])
    })

    it("keep the verses that exist, and have a text without the best one", async () => {
        const [found] = await findPlaces(await createBible(), [place("John", 3, 35, 50, 45)])
        expect(found.name).toBe("John 3:35-36")
        expect(found.text).toContain("Verse 35")
    })

    it("know the other names of a book", async () => {
        const bible = await createBible({
            19: "Psalms",
            22: "Song of Solomon",
            62: "1 John",
            66: "Revelation"
        })
        const list = ["Psalm", "Song of Songs", "First John", "I John", "1st John", "Revelations"].map((name, i) => place(name, 1, i + 1))
        expect(await places(bible, list)).toEqual(["Psalms 1:1", "Song of Solomon 1:2", "1 John 1:3", "1 John 1:4", "1 John 1:5", "Revelation 1:6"])
    })

    it("have the names of a Spanish Bible, or the own ones", async () => {
        const bible = await createBible({ 19: "Salmos", 43: "Juan", 62: "1 Juan" })
        expect(await places(bible, [place("John"), place("1 John"), place("Psalms"), place("Juan", 4)], { divider: "," })).toEqual(["Juan 3,16", "1 Juan 3,16", "Salmos 3,16", "Juan 4,16"])
        expect(await places(bible, [place("John")], { names: ["Salmos", "S. Juan"] })).toEqual(["S. Juan 3:16"])
    })

    // a Bible from the internet, or one with more books
    it("are found with other numbers and string ids", async () => {
        const create = (books: any[]) => {
            const data = books.map((a) => ({
                ...a,
                chapters: [
                    {
                        number: "3",
                        verses: [{ number: "15", endNumber: "16", text: "Two in one" }]
                    }
                ]
            }))
            const getBook = async (number: any) => {
                const book = data.find((a) => a.number === number)
                return {
                    data: book,
                    getChapter: async () => ({ data: book.chapters[0] })
                }
            }
            return { data: { books: data }, getBook }
        }
        const online = create([
            { number: "1", id: "MAT", name: "Mateo" },
            { number: "2", id: "JHN", name: "Juan" }
        ])
        const found = await findPlaces(online as any, [place("John"), place("Genesis"), place("Exodus")])
        expect(found.map((a) => [a.name, a.text, a.refs])).toEqual([["Juan 3:15", "Two in one", [{ book: "2", chapter: 3, verse: 15 }]]])

        const more = create([
            { number: 19, name: "Esther" },
            { number: 23, name: "Psalms" }
        ])
        expect(await places(more, [place("Psalm")])).toEqual(["Psalms 3:15"])
    })

    it("fail when the Bible can not be read", async () => {
        const bible: any = {
            ...(await createBible()),
            getBook: () => Promise.reject(new Error("no internet"))
        }
        await expect(findPlaces(bible, [place("John")])).rejects.toThrow("no internet")
    })
})
