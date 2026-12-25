import { describe, expect, it } from "vitest"
import { findCategory } from "./itemCategory"

const categories: any = {
    song: { name: "category.song", icon: "song", default: true },
    presentation: { name: "category.presentation", icon: "presentation", default: true },
    hymns: { name: "Hymns", icon: "song" },
    youth: { name: "Youth", icon: "fire" }
}

describe("findCategory", () => {
    it("uses the default category when none is open", () => {
        expect(findCategory("song", categories, "all")).toBe("song")
        expect(findCategory("presentation", categories, undefined)).toBe("presentation")
    })

    it("uses the open category, unless it is for the other kind", () => {
        expect(findCategory("song", categories, "hymns")).toBe("hymns")
        expect(findCategory("presentation", categories, "hymns")).toBe("presentation")
        expect(findCategory("song", categories, "presentation")).toBe("song")
        expect(findCategory("presentation", categories, "youth")).toBe("youth")
    })

    it("falls back to a category with the same icon, then to none", () => {
        expect(findCategory("song", { hymns: categories.hymns }, "all")).toBe("hymns")
        expect(findCategory("song", {}, "all")).toBe(null)
    })
})
