import { describe, expect, it } from "vitest"
import { findMovedIndex } from "./liveRows"

const rows = (list: string) => list.split(" ").map((item) => ({ id: item, text: item.toUpperCase() }))

describe("where the slide on screen is after a change", () => {
    const before = rows("v1 v1b c v2 c b c")

    it("stays when nothing moved", () => {
        expect(findMovedIndex(before, before, 4)).toBe(4)
    })

    it("follows slides added or removed above it", () => {
        expect(findMovedIndex(before, rows("new v1 v1b c v2 c b c"), 4)).toBe(5)
        expect(findMovedIndex(before, rows("v1 c v2 c b c"), 4)).toBe(3)
    })

    it("stays in place when its own words change", () => {
        expect(findMovedIndex(before, rows("v1 v1b x v2 x b x"), 2)).toBe(2)
        expect(findMovedIndex(before, rows("v1 v1b x v2 x b x"), 4)).toBe(4)
        expect(findMovedIndex(before, rows("v1 v1b x y v2 x y b x y"), 4)).toBe(5)
    })

    it("finds the same words in a slide with a new id", () => {
        const moved = rows("a v1 v1b c v2 c b c").map((row) => ({ ...row, id: row.id + "-new" }))
        expect(findMovedIndex(before, moved, 3)).toBe(4)
    })

    it("uses the closest slide when it is removed", () => {
        expect(findMovedIndex(rows("a b c"), rows("a c"), 1)).toBe(0)
        expect(findMovedIndex(rows("a b"), [], 1)).toBe(-1)
    })
})
