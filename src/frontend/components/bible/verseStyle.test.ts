import { describe, expect, it } from "vitest"
import { areVersesOnOwnLines, getNumberStyle } from "./verseStyle"

describe("the numbers of the verses", () => {
    it("are readable in the built-in templates", () => {
        expect(getNumberStyle("font-size: 40px;color: rgb(255 255 255 / 0.6);")).toBe("font-size: 52px;position: relative;top: -0.35em;")
        expect(getNumberStyle("font-size: 30px;color:rgb(255 255 255 / 0.6);text-shadow:0px 0px 0px #000000;")).toBe("font-size: 39px;position: relative;top: -0.35em;")
    })

    it("keep a style the user made", () => {
        expect(getNumberStyle("font-size: 40px;color: red;")).toBe("font-size: 40px;color: red;")
        expect(getNumberStyle()).toBe("")
    })
})

describe("verses on their own lines", () => {
    it("is on until it is turned off", () => {
        expect(areVersesOnOwnLines({})).toBe(true)
        expect(areVersesOnOwnLines({ versesOnIndividualLines: true })).toBe(true)
        expect(areVersesOnOwnLines({ versesOnIndividualLines: false })).toBe(false)
    })
})
