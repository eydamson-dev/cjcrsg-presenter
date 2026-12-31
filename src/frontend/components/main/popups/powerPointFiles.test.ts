import { describe, expect, it } from "vitest"
import { splitPowerPointFiles } from "./powerPointFiles"

describe("dropped presentation files", () => {
    it("takes all PowerPoint files, whatever the letter case", () => {
        const paths = ["C:\\Sunday\\a.pptx", "/home/b.PPT", "/home/c.pptm"]
        expect(splitPowerPointFiles(paths)).toEqual({ powerPoints: paths, others: [] })
    })

    it("leaves other files out of the question", () => {
        expect(splitPowerPointFiles(["a.pptx", "b.key"])).toEqual({ powerPoints: ["a.pptx"], others: ["b.key"] })
    })

    it("has nothing to ask about without files", () => {
        expect(splitPowerPointFiles([])).toEqual({ powerPoints: [], others: [] })
    })
})
