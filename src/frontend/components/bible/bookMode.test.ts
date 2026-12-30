import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ENGLISH = vi.hoisted(() =>
    "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalm,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(
        ","
    )
)
const mocks = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock("../../converters/bebliaBible", () => ({ defaultBibleBookNames: Object.fromEntries(ENGLISH.map((name, i) => [i + 1, name])) }))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return { customScriptureBooks: writable({}), scriptures: writable({}), special: writable({}) }
})
vi.mock("../drawer/bible/scripture", () => ({ loadJsonBible: mocks.load }))

import * as stores from "../../stores"
import { getChapterCount, findBookNames, listBooks, loadOtherBookNames, markLetters, moveInGrid, rememberBookNames, splitNumbers } from "./bookMode"

const TAGALOG =
    "Genesis,Exodus,Leviticus,Mga Bilang,Deuteronomio,Josue,Mga Hukom,Ruth,1 Samuel,2 Samuel,1 Mga Hari,2 Mga Hari,1 Mga Cronica,2 Mga Cronica,Ezra,Nehemias,Ester,Job,Mga Salmo,Mga Kawikaan,Ang Mangangaral,Ang Awit,Isaias,Jeremias,Mga Panaghoy,Ezekiel,Daniel,Hoseas,Joel,Amos,Obadias,Jonas,Micas,Nahum,Habakuk,Zefanias,Hageo,Zacarias,Malakias,Mateo,Marcos,Lucas,Juan,Mga Gawa,Mga Taga-Roma,1 Mga Taga-Corinto,2 Mga Taga-Corinto,Mga Taga-Galacia,Mga Taga-Efeso,Mga Taga-Filipos,Mga Taga-Colosas,1 Mga Taga-Tesalonica,2 Mga Taga-Tesalonica,1 Timoteo,2 Timoteo,Tito,Filemon,Mga Hebreo,Santiago,1 Pedro,2 Pedro,1 Juan,2 Juan,3 Juan,Judas,Pahayag".split(
        ","
    )

const toBooks = (names: string[]) => names.map((name, i) => ({ number: i + 1, name }))
const kept = { en: ENGLISH, tl: TAGALOG }
const bibles = { en: {}, tl: {} }
const english = listBooks(toBooks(ENGLISH), undefined, kept, "en", bibles)
const tagalog = listBooks(toBooks(TAGALOG), undefined, kept, "tl", bibles)

// the number of the first book that is found
const first = (books: typeof english, typed: string) => {
    const found = findBookNames(books, splitNumbers(typed).text)[0]
    return found ? ENGLISH[found.index] : null
}

describe("finding a book", () => {
    const words: [string, string | null][] = [
        ["john", "John"],
        ["filip", "Philippians"],
        ["phil", "Philippians"],
        ["jhon", "John"],
        ["1cor", "1 Corinthians"],
        ["1 co", "1 Corinthians"],
        ["gawa", "Acts"],
        ["songs", "Song of Solomon"],
        ["kawi", "Proverbs"],
        ["jn", "John"],
        ["revel", "Revelation"],
        ["psa", "Psalm"],
        ["filip 4 13", "Philippians"],
        ["tesal", "1 Thessalonians"],
        ["genisis", "Genesis"],
        ["ephes", "Ephesians"],
        ["xx", null]
    ]

    it.each(words)("finds %s with an English Bible open", (typed, book) => expect(first(english, typed)).toBe(book))
    it.each(words)("finds %s with a Tagalog Bible open", (typed, book) => expect(first(tagalog, typed)).toBe(book))

    it("shows the other name when that one fits better", () => {
        expect(findBookNames(tagalog, "john")[0]).toMatchObject({ name: "Juan", also: "John" })
        expect(findBookNames(english, "john")[0]).toMatchObject({ name: "John", also: "" })
    })

    it("lists the numbered books after the one without a number", () => {
        expect(findBookNames(english, "john").map((a) => a.name)).toEqual(["John", "1 John", "2 John", "3 John"])
    })

    it("shows at most 8 books", () => {
        expect(findBookNames(english, "1").length).toBe(8)
    })

    it("finds names that are not in Latin letters", () => {
        const books = [{ names: ["Бытие"] }, { names: ["Исход"] }]
        expect(findBookNames(books, "исх").map((a) => a.name)).toEqual(["Исход"])
    })

    it("keeps the numbers for the search", () => {
        expect(splitNumbers("john 3 16")).toEqual({ text: "john", numbers: "3 16" })
        expect(splitNumbers("1 co 3:4-6")).toEqual({ text: "1 co", numbers: "3:4-6" })
        expect(splitNumbers("1cor")).toEqual({ text: "1cor", numbers: "" })
        expect(splitNumbers("  ")).toEqual({ text: "", numbers: "" })
    })

    it("marks the typed letters", () => {
        expect(markLetters("Mga Taga-Filipos", "filip").filter((a) => a.isMatch)).toEqual([{ text: "Filip", isMatch: true }])
    })
})

describe("moving in the grid", () => {
    // 39 books in 6 columns are 7 rows, and 27 are 5 rows
    const move = (index: number, key: string) => moveInGrid(index, key, [39, 27], 6)

    it("goes one column to the side", () => {
        expect(move(0, "ArrowRight")).toBe(7)
        expect(move(7, "ArrowLeft")).toBe(0)
        expect(move(39, "ArrowRight")).toBe(44)
    })

    it("stops at the sides", () => {
        expect(move(3, "ArrowLeft")).toBe(3)
        expect(move(36, "ArrowRight")).toBe(36)
    })

    it("goes to the last book when the last column is shorter", () => {
        expect(move(34, "ArrowRight")).toBe(38)
    })

    it("goes up and down through all books", () => {
        expect(move(38, "ArrowDown")).toBe(39)
        expect(move(0, "ArrowUp")).toBe(0)
        expect(move(65, "ArrowDown")).toBe(65)
    })
})

describe("the names of the Bibles", () => {
    beforeEach(() => {
        stores.special.set({})
        stores.scriptures.set({})
        mocks.load.mockReset()
    })

    it("uses the own name first, also a renamed one", () => {
        const books = listBooks(toBooks(TAGALOG), ["Simula"], kept, "tl", bibles)
        expect(books[0].names).toEqual(["Simula", "Genesis"])
        expect(books[42].names).toEqual(["Juan", "John"])
    })

    it("leaves out removed Bibles", () => {
        expect(listBooks(toBooks(ENGLISH), undefined, kept, "en", { en: {} })[42].names).toEqual(["John"])
    })

    it("does not compare a Bible with another number of books", () => {
        expect(listBooks(toBooks(TAGALOG.slice(39)), undefined, kept, "tl", bibles)[0].names).toEqual(["Mateo"])
        rememberBookNames("part", toBooks(TAGALOG.slice(39)))
        expect(get(stores.special).bibleBookNames).toBeUndefined()
    })

    it("keeps the names in the order of the book numbers", () => {
        rememberBookNames("tl", toBooks(TAGALOG).reverse())
        expect(get(stores.special).bibleBookNames.tl).toEqual(TAGALOG)
    })

    it("reads the other Bibles on this computer once, also when one fails", async () => {
        stores.scriptures.set({ broken: { name: "Broken" }, online: { name: "Online", api: true }, two: { name: "Two", collection: { versions: [] } }, tl: { name: "Tagalog" } })
        mocks.load.mockImplementation(async (id: string) => {
            if (id === "broken") throw new Error("broken")
            return { data: { books: toBooks(TAGALOG) } }
        })
        vi.spyOn(console, "error").mockImplementation(() => {})

        await loadOtherBookNames()
        await loadOtherBookNames()

        expect(mocks.load.mock.calls.map((a) => a[0])).toEqual(["broken", "tl"])
        expect(Object.keys(get(stores.special).bibleBookNames)).toEqual(["tl"])
        vi.restoreAllMocks()
    })
})

describe("getChapterCount", () => {
    it("knows the usual number when the Bible does not tell", () => {
        expect(getChapterCount([], 42, 66)).toBe(21)
        expect(getChapterCount([22], 0, 66)).toBe(22)
        expect(getChapterCount([], 0, 73)).toBe(0)
    })
})
