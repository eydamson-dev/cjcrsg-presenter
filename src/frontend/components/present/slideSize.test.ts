import { describe, expect, it } from "vitest"
import { clampSlideSize, getColumns, getSlideSize, SLIDE_SIZE } from "./slideSize"

describe("size of the slides in the strip", () => {
    it("gives a number in a row for each size", () => {
        expect([1, 2, 3, 4, 5, 6, 7].map(getColumns)).toEqual([9, 8, 7, 6, 5, 4, 3])
    })

    it("starts at 5 in a row", () => {
        expect(getColumns(getSlideSize(undefined))).toBe(5)
    })

    it("starts again from a wrong stored value", () => {
        for (const stored of [null, "", "big", NaN, {}, 0, 8, -3, 2.5]) expect(getSlideSize(stored)).toBe(SLIDE_SIZE.default)
        expect(getSlideSize(2)).toBe(2)
    })

    it("holds the limits", () => {
        expect(clampSlideSize(0)).toBe(1)
        expect(clampSlideSize(8)).toBe(7)
        expect(getColumns(0)).toBe(9)
        expect(getColumns(100)).toBe(3)
    })
})
