import { describe, expect, it } from "vitest"
import { getTickedIndexes } from "./tickedSlides"

describe("getTickedIndexes", () => {
    it("returns the ticked slides and the open one, sorted and only once", () => {
        expect(getTickedIndexes("a", { showId: "a", indexes: [3, 0, 3] }, 1, 4)).toEqual([0, 1, 3])
    })
    it("leaves out places that are not there", () => {
        expect(getTickedIndexes("a", { showId: "a", indexes: [-1, 2, 9, 1.5] }, 0, 3)).toEqual([0, 2])
    })
    it("uses only the open slide when another show was ticked", () => {
        expect(getTickedIndexes("b", { showId: "a", indexes: [0, 2] }, 1, 4)).toEqual([1])
    })
    it("returns nothing for a show without slides", () => {
        expect(getTickedIndexes("a", { showId: "a", indexes: [0] }, 0, 0)).toEqual([])
    })
})
