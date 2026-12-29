import { get } from "svelte/store"
import { describe, expect, it } from "vitest"
import { bibleSide, getChapterToFollow, getLiveRows, isSelectionLive, type LiveRow, toggleHistory } from "./liveVerses"
import type { LiveVerses, VerseRef } from "./verseList"

const verses = Array.from({ length: 21 }, (_, i) => ({ id: String(i + 1), number: i + 1, endNumber: 0, html: "" }))
const open = { book: 43, chapter: 3, verses }

const ref = (verse: number, chapter = 3, book = 43): VerseRef => ({ book, chapter, verse })
const onScreen = (screens: VerseRef[][], index = 0): LiveVerses => ({ bible: "kjv", screens, index })
const single = (verse: number, chapter = 3, book = 43) => onScreen([[ref(verse, chapter, book)]])

// "16*" is on the screen, "[16]" is selected
const names = (rows: LiveRow[]) => rows.map((row) => (row.heading ? row.heading : `${row.isSelected ? "[" : ""}${row.verse.id}${row.isSelected ? "]" : ""}${row.isLive ? "*" : ""}`))
const all = verses.map((a) => a.id)
const range = (from: number, to: number) => all.slice(from - 1, to)

describe("the rows of the open chapter", () => {
    it("has all verses, and none red, when nothing is on the screen", () => {
        expect(names(getLiveRows(open, null, []))).toEqual(all)
    })

    it("marks the verse on the screen", () => {
        expect(names(getLiveRows(open, single(16), []))).toEqual([...range(1, 15), "16*", ...range(17, 21)])
    })

    it("marks several verses where they are, and the selected ones", () => {
        const rows = names(getLiveRows(open, onScreen([[ref(7), ref(14), ref(16)]]), [ref(7)]))
        expect(rows).toEqual([...range(1, 6), "[7]*", ...range(8, 13), "14*", "15", "16*", ...range(17, 21)])
    })

    it("lists the next screens right after the one on the screen", () => {
        const screens = [[ref(7), ref(14)], [ref(16)], [ref(18)]]
        expect(names(getLiveRows(open, onScreen(screens), []))).toEqual([...range(1, 6), "7*", "14*", "next", "16", "then", "18", ...range(8, 13), "15", "17", ...range(19, 21)])
    })

    it("keeps the screens before in their place", () => {
        const screens = [[ref(16), ref(17)], [ref(18), ref(19)], [ref(20)]]
        expect(names(getLiveRows(open, onScreen(screens, 1), []))).toEqual([...range(1, 17), "18*", "19*", "next", "20", "21"])
        expect(names(getLiveRows(open, onScreen(screens, 2), []))).toEqual([...range(1, 19), "20*", "21"])
    })

    it("has no red row when the screen is in another chapter or book", () => {
        expect(names(getLiveRows(open, single(16, 4), []))).toEqual(all)
        expect(names(getLiveRows(open, single(16, 3, 44), []))).toEqual(all)
        expect(names(getLiveRows(open, onScreen([[ref(1, 4)], [ref(2, 4)]]), []))).toEqual(all)
    })

    it("shows what comes next when only that is in the open chapter", () => {
        const rows = names(getLiveRows(open, onScreen([[ref(36, 2)], [ref(2)]]), []))
        expect(rows).toEqual(["1", "next", "2", ...range(3, 21)])
    })

    it("finds a verse that is two in one", () => {
        const joined = { ...open, verses: [{ id: "16-17", number: 16, endNumber: 17, html: "" }] }
        expect(names(getLiveRows(joined, single(17), [ref(16)]))).toEqual(["[16-17]*"])
    })

    it("is empty while the chapter is loading", () => {
        expect(getLiveRows({ ...open, verses: null }, onScreen([[ref(1)], [ref(2)]]), [])).toEqual([])
    })
})

describe("if the selection is on the screen", () => {
    it("is, when exactly these verses are on it or on its other screens", () => {
        expect(isSelectionLive([ref(7), ref(14)], onScreen([[ref(7), ref(14)]]), "kjv")).toBe(true)
        expect(isSelectionLive([ref(7), ref(14)], onScreen([[ref(7)], [ref(14)]], 1), "kjv")).toBe(true)
    })

    it("is not with more, fewer or other verses, another Bible or a cleared screen", () => {
        expect(isSelectionLive([ref(7)], onScreen([[ref(7), ref(14)]]), "kjv")).toBe(false)
        expect(isSelectionLive([ref(7), ref(14)], single(7), "kjv")).toBe(false)
        expect(isSelectionLive([ref(8)], single(7), "kjv")).toBe(false)
        expect(isSelectionLive([ref(7)], single(7), "web")).toBe(false)
        expect(isSelectionLive([ref(7)], null, "kjv")).toBe(false)
    })
})

describe("opening the chapter that is on the screen", () => {
    it("follows into the next chapter and book", () => {
        expect(getChapterToFollow(single(21), single(1, 4), open, [])).toEqual({ book: 43, chapter: 4 })
        expect(getChapterToFollow(single(21), single(1, 1, 44), open, [])).toEqual({ book: 44, chapter: 1 })
    })

    it("follows to another screen in another chapter, also of the selection", () => {
        const screens = [[ref(21)], [ref(1, 4)]]
        expect(getChapterToFollow(onScreen(screens), onScreen(screens, 1), open, [ref(21), ref(1, 4)])).toEqual({ book: 43, chapter: 4 })
    })

    it("stays when another chapter was open", () => {
        expect(getChapterToFollow(single(21, 5), single(1, 6), open, [])).toBeNull()
    })

    it("stays when the chapter is the same, or the screen was empty or cleared", () => {
        expect(getChapterToFollow(single(16), single(17), open, [])).toBeNull()
        expect(getChapterToFollow(null, single(1, 4), open, [])).toBeNull()
        expect(getChapterToFollow(single(16), null, open, [])).toBeNull()
    })

    it("stays when a selection is shown that starts in another chapter", () => {
        const selection = [ref(36, 2), ref(1)]
        expect(getChapterToFollow(single(16), onScreen([[ref(36, 2)], [ref(1)]]), open, selection)).toBeNull()
    })
})

describe("the history", () => {
    it("opens and closes, also from the options", () => {
        bibleSide.set("options")
        toggleHistory()
        expect(get(bibleSide)).toBe("history")
        toggleHistory()
        expect(get(bibleSide)).toBe("verses")
    })
})
