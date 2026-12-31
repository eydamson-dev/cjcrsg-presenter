import { describe, expect, it } from "vitest"
import { limitChapterWidth } from "./chapterWidth"

describe("limitChapterWidth", () => {
    it("keeps a width that fits, as a whole number", () => {
        expect(limitChapterWidth(300, 900, false)).toBe(300)
        expect(limitChapterWidth(92.6, 900, true)).toBe(93)
    })

    it("has a minimum for each look", () => {
        expect(limitChapterWidth(20, 900, false)).toBe(126)
        expect(limitChapterWidth(-50, 900, true)).toBe(70)
    })

    it("leaves room for the books", () => {
        expect(limitChapterWidth(800, 600, false)).toBe(430)
        expect(limitChapterWidth(800, 600, true)).toBe(430)
    })

    it("gives the chapters their minimum when there is no room for both", () => {
        expect(limitChapterWidth(300, 250, false)).toBe(126)
        expect(limitChapterWidth(300, 200, true)).toBe(70)
    })
})
