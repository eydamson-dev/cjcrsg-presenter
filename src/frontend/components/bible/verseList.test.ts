import { describe, expect, it } from "vitest"
import { type BookVerses, formatVerses, fromReference, getNextVerse, getPreviousVerse, splitVerses, toReference, type VerseRef } from "./verseList"

const john = (...verses: number[]): VerseRef[] => verses.map((verse) => ({ book: 43, chapter: 3, verse }))
const ref = (book: number, chapter: number, verse: number): VerseRef => ({ book, chapter, verse })
const count = (length: number) => Array.from({ length }, (_, i) => i + 1)
// a small Bible: the second book has no verse 2 in chapter 1
const BIBLE: BookVerses[] = [
    {
        book: 1,
        chapters: [
            { chapter: 1, verses: count(3) },
            { chapter: 2, verses: count(2) }
        ]
    },
    { book: 2, chapters: [{ chapter: 1, verses: [1, 3] }] }
]

describe("names of verses", () => {
    it("writes ranges and single verses", () => {
        expect(formatVerses(john(7, 14, 16))).toBe("7, 14, 16")
        expect(formatVerses(john(16, 17, 18, 19, 20))).toBe("16-20")
        expect(formatVerses(john(20, 3, 2, 3, 1))).toBe("1-3, 20")
        expect(formatVerses([])).toBe("")
    })
    it("writes the next chapter", () => {
        expect(formatVerses([ref(43, 3, 36), ref(43, 4, 1), ref(43, 4, 2)])).toBe("36-4:2")
        expect(formatVerses([ref(43, 3, 16), ref(43, 4, 5), ref(43, 4, 7)])).toBe("16, 4:5, 7")
        expect(formatVerses([ref(43, 3, 16), ref(43, 4, 5)], [], ",")).toBe("16, 4,5")
    })
    it("knows where a chapter ends", () => {
        expect(formatVerses([ref(1, 1, 2), ref(1, 2, 1)], BIBLE)).toBe("2, 2:1")
        expect(formatVerses([ref(1, 1, 3), ref(1, 2, 1)], BIBLE)).toBe("3-2:1")
        expect(formatVerses([ref(2, 1, 1), ref(2, 1, 3)], BIBLE)).toBe("1-3")
    })
})

describe("the form of the selection", () => {
    it("sorts, and has no doubles", () => {
        expect(toReference([ref(43, 4, 1), ...john(16, 7, 16)])).toEqual({ book: 43, chapters: [3, 4], verses: [[7, 16], [1]] })
        expect(toReference([])).toBeNull()
    })
    it("reads ids in every form", () => {
        expect(fromReference({ book: 43, chapters: ["4", 3], verses: [["1"], ["16_2", "16_1", "7", "20-21"]] })).toEqual([...john(7, 16, 20), ref(43, 4, 1)])
        expect(fromReference({ book: 43, chapters: [3], verses: [] })).toEqual([])
        expect(fromReference(undefined)).toEqual([])
    })
})

describe("splitting", () => {
    it("fills each screen", async () => {
        expect(await splitVerses(john(16, 17, 18, 19, 20), (screen) => screen.length <= 2)).toEqual([john(16, 17), john(18, 19), john(20)])
        expect(await splitVerses(john(16, 14, 7), async () => true)).toEqual([john(7, 14, 16)])
        expect(await splitVerses([], () => true)).toEqual([])
    })
    it("keeps a verse that never fits on its own screen", async () => {
        expect(await splitVerses(john(1, 2, 3), (screen) => !screen.some((a) => a.verse === 2))).toEqual([john(1), john(2), john(3)])
        expect(await splitVerses(john(1), () => false)).toEqual([john(1)])
    })
})

describe("the next and previous verse", () => {
    it("goes on in the chapter", () => {
        const chapter = [{ book: 43, chapters: [{ chapter: 3, verses: count(36) }] }]
        expect(getNextVerse(john(7, 14, 16)[2], chapter)).toEqual(ref(43, 3, 17))
        expect(getPreviousVerse(ref(43, 3, 17), chapter)).toEqual(ref(43, 3, 16))
        expect(getNextVerse(ref(2, 1, 1), BIBLE)).toEqual(ref(2, 1, 3))
    })
    it("goes into another chapter and book", () => {
        expect(getNextVerse(ref(1, 1, 3), BIBLE)).toEqual(ref(1, 2, 1))
        expect(getPreviousVerse(ref(1, 2, 1), BIBLE)).toEqual(ref(1, 1, 3))
        expect(getNextVerse(ref(1, 2, 2), BIBLE)).toEqual(ref(2, 1, 1))
        expect(getPreviousVerse(ref(2, 1, 1), BIBLE)).toEqual(ref(1, 2, 2))
    })
    it("stops at both ends of the Bible", () => {
        expect(getPreviousVerse(ref(1, 1, 1), BIBLE)).toBeNull()
        expect(getNextVerse(ref(2, 1, 3), BIBLE)).toBeNull()
        expect(getNextVerse(ref(9, 1, 1), BIBLE)).toBeNull()
    })
})
