import { describe, expect, it } from "vitest"
import { addRecent, getColorName, getTextContrast, suggestTextColors, TEXT_COLORS, toHexColor } from "./textColors"

describe("suggested text colors", () => {
    const backgrounds = ["#000000", "#14224D", "#DDE7F0", "#FFFFFF", "#7A1020", "#FFD43B", "#0B5D3B"]

    it.each(backgrounds)("can all be read on %s", (background) => {
        const colors = suggestTextColors(background)
        expect(colors).toHaveLength(5)
        expect(new Set(colors).size).toBe(5)
        colors.forEach((color) => expect(getTextContrast(color, background)).toBeGreaterThanOrEqual(4.5))
    })

    it("starts with white on dark and with near black on light", () => {
        expect(suggestTextColors("#14224D")[0]).toBe("#FFFFFF")
        expect(suggestTextColors("#DDE7F0")[0]).toBe("#10131F")
    })

    it("gives the best there is on a middle gray", () => {
        expect(suggestTextColors("#777777")).toHaveLength(5)
    })
})

describe("color names", () => {
    it("reads the formats used in slides", () => {
        expect(toHexColor("#fff")).toBe("#FFFFFF")
        expect(toHexColor("rgb(20 34 77 / 0.5)")).toBe("#14224D")
        expect(toHexColor("rgb(20, 34, 77)")).toBe("#14224D")
        expect(toHexColor("linear-gradient(120deg, #000 0%, #fff 100%)")).toBe("")
        expect(toHexColor(undefined)).toBe("")
    })

    it("names every color of the palette by its column", () => {
        const names = TEXT_COLORS.map((row) => row.map(getColorName))
        expect(names[0]).toEqual(["white", "pink", "orange", "yellow", "green", "teal", "blue", "purple", "pink"])
        expect(names[1]).toEqual(["gray", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"])
        expect(names[2]).toEqual(["black", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"])
        expect(getColorName("#14224D")).toBe("navy")
    })

    it("remembers the last used values", () => {
        expect(addRecent(["a", "b"], "b")).toEqual(["b", "a"])
        expect(addRecent(undefined, "a")).toEqual(["a"])
        expect(addRecent(["1", "2", "3"], "4", 3)).toEqual(["4", "1", "2"])
    })
})
