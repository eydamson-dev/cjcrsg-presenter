import { describe, expect, it, vi } from "vitest"
import { LOOKS } from "./backgroundStyle"
import { getColorTool, readColor, resetColor, setColor } from "./colorTools"

// the lists of the app come with it, and it asks for the whole window
vi.mock("../helpers/array", () => ({ clone: (a: any) => structuredClone(a) }))

const OWN = "drop-shadow(0px 0px 4px rgb(0, 0, 0)) sepia(.35) saturate(1.4) brightness(0.8)"

describe("color tools", () => {
    it("takes the limits of the app", () => {
        expect(getColorTool("brightness")).toMatchObject({ min: 20, max: 180, normal: 100 })
        expect(getColorTool("saturate")).toMatchObject({ min: 0, max: 200, normal: 100 })
        expect(getColorTool("blur")).toMatchObject({ min: 0, max: 50, normal: 0 })
    })
    it("reads what is shown, also without the part", () => {
        expect(readColor(OWN, "saturate")).toBe(140)
        expect(readColor(OWN, "brightness")).toBe(80)
        expect(readColor(OWN, "contrast")).toBe(100)
        expect(readColor("hue-rotate(-10deg) invert(50%) blur(5px)", "hue-rotate")).toBe(-10)
        expect(readColor("hue-rotate(-10deg) invert(50%) blur(5px)", "invert")).toBe(50)
        expect(readColor("hue-rotate(-10deg) invert(50%) blur(5px)", "blur")).toBe(5)
    })
    it("writes one part, and keeps the others and what it does not know", () => {
        expect(setColor(OWN, "saturate", 60)).toBe("drop-shadow(0px 0px 4px rgb(0, 0, 0)) sepia(.35) saturate(0.6) brightness(0.8)")
        expect(setColor(OWN, "blur", 3)).toBe(`${OWN} blur(3px)`)
        expect(setColor("", "hue-rotate", 90)).toBe("hue-rotate(90deg)")
        expect(setColor("none", "invert", 100)).toBe("invert(1)")
        expect(setColor("", "brightness", 9999)).toBe("brightness(10)")
    })
    it("resets only one", () => {
        expect(resetColor(OWN, "saturate")).toBe("drop-shadow(0px 0px 4px rgb(0, 0, 0)) sepia(.35) brightness(0.8)")
        expect(resetColor("brightness(0.5)", "brightness")).toBe("")
    })
    it("keeps the parts of a look", () => {
        for (const { filter } of LOOKS) {
            const parts = filter.split(" ").filter((part) => part && !part.startsWith("blur("))
            const changed = setColor(filter, "blur", 4)
            expect(changed.split(" ")).toEqual([...parts, "blur(4px)"])
            expect(resetColor(changed, "blur")).toBe(filter)
        }
    })
})
