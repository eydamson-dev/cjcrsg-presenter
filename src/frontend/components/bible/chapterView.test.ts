import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async () => ({ special: (await import("svelte/store")).writable({}) }))

import { special } from "../../stores"
import { isChapterList, switchChapterView } from "./chapterView"

beforeEach(() => special.set({}))

describe("the look of the chapters", () => {
    it("is side by side when nothing is saved", () => {
        expect(get(isChapterList)).toBe(false)
    })
    it("switches to one list and back", () => {
        switchChapterView()
        expect(get(isChapterList)).toBe(true)
        expect(get(special).bibleChapters).toBe("list")
        switchChapterView()
        expect(get(isChapterList)).toBe(false)
        expect(get(special).bibleChapters).toBe("grid")
    })
    it("keeps the other choices", () => {
        special.set({ presentLayout: "columns" })
        switchChapterView()
        expect(get(special)).toEqual({ presentLayout: "columns", bibleChapters: "list" })
    })
})
