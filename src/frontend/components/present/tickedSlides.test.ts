import { get } from "svelte/store"
import { beforeEach, describe, expect, it } from "vitest"
import { clearTicks, createTickGuard, getTickedIndexes, tickAll, tickedSlides, tickRange, toggleTick } from "./tickedSlides"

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

const ticked = (openIndex = 0, count = 5) => getTickedIndexes("a", get(tickedSlides), openIndex, count)

describe("ticking", () => {
    beforeEach(clearTicks)

    it("ticks and unticks one slide", () => {
        toggleTick("a", 2, 0)
        toggleTick("a", 3, 0)
        expect(ticked()).toEqual([0, 2, 3])
        toggleTick("a", 2, 0)
        expect(ticked()).toEqual([0, 3])
    })
    it("cannot untick the open slide", () => {
        toggleTick("a", 1, 1)
        expect(ticked(1)).toEqual([1])
        tickAll("a", 5)
        toggleTick("a", 1, 1)
        expect(ticked(1)).toEqual([0, 1, 2, 3, 4])
    })
    it("ticks a row of slides from the open one, forwards and backwards", () => {
        tickRange("a", 3, 1)
        expect(ticked(1)).toEqual([1, 2, 3])
        tickRange("a", 0, 1)
        expect(ticked(1)).toEqual([0, 1, 2, 3])
    })
    it("selects all, and none leaves the open slide", () => {
        tickAll("a", 5)
        expect(ticked()).toEqual([0, 1, 2, 3, 4])
        clearTicks()
        expect(ticked(2)).toEqual([2])
    })
    it("does not keep the ticks of another show", () => {
        toggleTick("b", 4, 0)
        toggleTick("a", 2, 0)
        expect(ticked()).toEqual([0, 2])
    })
})

describe("createTickGuard", () => {
    const changes: [string, Parameters<ReturnType<typeof createTickGuard>>][] = [
        ["the show", ["b", "l", ["1", "2", "3"], true]],
        ["the arrangement", ["a", "m", ["1", "2", "3"], true]],
        ["an added slide", ["a", "l", ["1", "2", "3", "4"], true]],
        ["a removed slide", ["a", "l", ["1", "3"], true]],
        ["a moved slide", ["a", "l", ["2", "1", "3"], true]],
        ["a closed Media tab", ["a", "l", ["1", "2", "3"], false]]
    ]

    it.each(changes)("removes the ticks after %s", (_, change) => {
        const guard = createTickGuard()
        guard("a", "l", ["1", "2", "3"], true)
        tickAll("a", 3)
        guard(...change)
        expect(get(tickedSlides).indexes).toEqual([])
    })
    it("keeps the ticks when nothing changed", () => {
        const guard = createTickGuard()
        guard("a", "l", ["1", "2"], true)
        tickAll("a", 2)
        guard("a", "l", ["1", "2"], true)
        expect(get(tickedSlides).indexes).toEqual([0, 1])
    })
})
