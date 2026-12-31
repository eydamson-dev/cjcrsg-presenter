import { describe, expect, it } from "vitest"
import type { OutSlide } from "../../../types/Show"
import { getPowerPointItem } from "./powerPointItem"

const powerPoint = { picture: "3.png", nextPicture: "4.png", notes: "Ask <them>\n\nWait", nextNotes: "Tell it slowly.", effectsLeft: 2 }
const slide: OutSlide = { type: "ppt", id: "/faith.pptx", page: 2, pages: 8, powerPoint }

describe("what a stage item shows of a PowerPoint", () => {
    it("is the slide on the screen, with its notes as they were written", () => {
        expect(getPowerPointItem(slide, 0)).toEqual({ picture: "3.png", notes: "Ask <them>\n\nWait" })
    })

    it("is the next slide with an offset of 1", () => {
        expect(getPowerPointItem(slide, 1)).toEqual({ picture: "4.png", notes: "Tell it slowly." })
    })

    it("is nothing with any other offset", () => {
        for (const offset of [-1, 2, 3]) expect(getPowerPointItem(slide, offset)).toEqual({ picture: "", notes: "" })
    })

    it("is nothing after the last slide, and until the file is read", () => {
        expect(getPowerPointItem({ ...slide, powerPoint: { ...powerPoint, nextPicture: "", nextNotes: "" } }, 1)).toEqual({ picture: "", notes: "" })
        expect(getPowerPointItem({ ...slide, powerPoint: undefined }, 0)).toEqual({ picture: "", notes: "" })
    })

    it("leaves songs, scripture and PDF files as they are", () => {
        for (const offset of [-1, 0, 1]) {
            expect(getPowerPointItem({ id: "song", layout: "a", index: 1 }, offset)).toBe(null)
            expect(getPowerPointItem({ id: "temp", tempItems: [] }, offset)).toBe(null)
            expect(getPowerPointItem({ type: "pdf", id: "/a.pdf", page: 0 }, offset)).toBe(null)
            expect(getPowerPointItem(null, offset)).toBe(null)
        }
    })
})
