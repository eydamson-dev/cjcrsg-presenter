import { describe, expect, it } from "vitest"
import { getLinesPerSlide, hasMultipleTextboxes, setLinesPerSlide } from "./lyricsText"

const song = "[Verse 1]\nOne\nTwo\n\nThree\nFour\n\n[Chorus]\nFive\nSix"

describe("setLinesPerSlide", () => {
    it("splits every part into slides with that many lines", () => {
        expect(setLinesPerSlide(song, 1)).toBe("[Verse 1]\nOne\n\nTwo\n\nThree\n\nFour\n\n[Chorus]\nFive\n\nSix")
    })

    it("joins slides of the same part, but never two parts", () => {
        expect(setLinesPerSlide(song, 4)).toBe("[Verse 1]\nOne\nTwo\nThree\nFour\n\n[Chorus]\nFive\nSix")
    })

    it("puts the lines that are left over on their own slide", () => {
        expect(setLinesPerSlide(song, 3)).toBe("[Verse 1]\nOne\nTwo\nThree\n\nFour\n\n[Chorus]\nFive\nSix")
    })

    it("changes nothing when the song already has that many lines", () => {
        expect(setLinesPerSlide(song, 2)).toBe(song)
    })

    it("keeps chords in the line they belong to", () => {
        expect(setLinesPerSlide("[Verse]\n[C]One\n[G/B]Two", 1)).toBe("[Verse]\n[C]One\n\n[G/B]Two")
    })

    it("does not take a line with only a chord and words for a new part", () => {
        expect(setLinesPerSlide("[Verse]\nOne\n\n[C]Two", 2)).toBe("[Verse]\nOne\n[C]Two")
    })

    it("keeps parts without words", () => {
        expect(setLinesPerSlide("[Verse]\nOne\n\n[Break]\n \n\n[Verse]\nOne", 2)).toBe("[Verse]\nOne\n\n[Break]\n \n\n[Verse]\nOne")
    })

    it("works for lyrics without any part names", () => {
        expect(setLinesPerSlide("One\nTwo\nThree", 2)).toBe("One\nTwo\n\nThree")
    })

    it("leaves slides with several text boxes alone", () => {
        const text = "[Verse]\n[#1]\nOne\nTwo\n[#2]\nUno\nDos"
        expect(hasMultipleTextboxes(text)).toBe(true)
        expect(setLinesPerSlide(text, 1)).toBe(text)
    })
})

describe("getLinesPerSlide", () => {
    it("finds the slide with the most lines, without counting part names", () => {
        expect(getLinesPerSlide(song)).toBe(2)
        expect(getLinesPerSlide("[Verse]\nOne\nTwo\nThree\n\nFour")).toBe(3)
        expect(getLinesPerSlide("")).toBe(0)
    })
})
