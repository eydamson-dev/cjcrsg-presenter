import { describe, expect, it } from "vitest"
import { isSameSlide } from "./sameSlide"

describe("isSameSlide", () => {
    const slide = { id: "hymn", layout: "all", index: 1 }
    const verses = (index: number, text = "") => ({ id: "temp", tempItems: [{ style: text }], scripture: { bible: "kjv", screens: [[], []], index } }) as any

    it("is the same place in a show, or the place it was moved to", () => {
        expect(isSameSlide(slide, { ...slide, line: 2 })).toBe(true)
        expect(isSameSlide(slide, { ...slide, index: 2 })).toBe(false)
        expect(isSameSlide(slide, { ...slide, index: 2, silentIndexUpdate: true })).toBe(true)
        expect(isSameSlide(slide, { ...slide, layout: "short" })).toBe(false)
        expect(isSameSlide(slide, { ...slide, id: "other", silentIndexUpdate: true })).toBe(false)
    })
    it("is the same verses, with any look", () => {
        expect(isSameSlide(verses(0), verses(0, "color: red;"))).toBe(true)
        expect(isSameSlide(verses(0), verses(1))).toBe(false)
    })
    it("compares the items when there are no verses", () => {
        const text = (style: string) => ({ id: "tempText", tempItems: [{ style }] }) as any
        expect(isSameSlide(text("a"), text("a"))).toBe(true)
        expect(isSameSlide(text("a"), text("b"))).toBe(false)
    })
    it("is nothing without a slide", () => {
        expect(isSameSlide(undefined, slide)).toBe(false)
        expect(isSameSlide(slide, null)).toBe(false)
    })
})
