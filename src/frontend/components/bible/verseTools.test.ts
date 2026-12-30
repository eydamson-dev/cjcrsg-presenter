import { describe, expect, it } from "vitest"
import { getVerseButtons, getVerseChange, hasJesusWords, type VerseButton, type VerseSettings } from "./verseTools"

const press = (button: VerseButton, value: string | number, settings: VerseSettings = {}) => getVerseButtons({ ...settings, ...getVerseChange(button, value) })

describe("the buttons of the verses", () => {
    it("shows the settings of a new user", () => {
        expect(getVerseButtons({ verseNumbers: true })).toMatchObject({ numbers: "show", lines: "new", perSlide: "auto", long: "whole", letters: "hide", splitAfter: 100, tolerance: 0, red: "off" })
    })

    const all: [VerseButton, (string | number)[]][] = [
        ["numbers", ["hide", "show"]],
        ["lines", ["same", "new"]],
        ["perSlide", [1, 2, 3, 4, "auto"]],
        ["long", ["split", "whole"]],
        ["letters", ["show", "hide"]],
        ["splitAfter", [3, 250]],
        ["tolerance", [100, 0]],
        ["red", ["on", "off"]],
        ["redColor", ["#1862AB"]]
    ]
    it.each(all)("keeps what is pressed: %s", (button, values) => {
        values.forEach((value) => expect(press(button, value)[button]).toBe(value))
    })

    it("goes from automatic to a number and back, and remembers the number", () => {
        expect(getVerseChange("perSlide", 2)).toEqual({ smartSplit: false, versesPerSlide: 2 })
        expect(press("perSlide", "auto", { smartSplit: false, versesPerSlide: 2 })).toMatchObject({ perSlide: "auto", count: 2 })
    })

    it("shows a number that is on no button in More", () => {
        expect(press("perSlide", "7")).toMatchObject({ perSlide: "more", count: 7 })
        expect(getVerseButtons({ versesPerSlide: 7 }).perSlide).toBe("auto")
    })

    it("keeps typed numbers inside their limits, and leaves out what is no number", () => {
        expect(getVerseChange("perSlide", "500")).toEqual({ smartSplit: false, versesPerSlide: 100 })
        expect(getVerseChange("splitAfter", "1")).toEqual({ longVersesChars: 3 })
        expect(getVerseChange("tolerance", "-5")).toEqual({ longVersesTolerance: 0 })
        expect(getVerseChange("tolerance", " ")).toBeNull()
        expect(getVerseChange("splitAfter", "abc")).toBeNull()
    })
})

describe("the words of Jesus", () => {
    const bible = (text: string) => [{ chapters: [] }, { chapters: [{ verses: [{ text: "One" }, { text }] }] }]

    it("finds them anywhere in the Bible", () => {
        expect(hasJesusWords(bible("He said: !{Two}!"))).toBe(true)
        expect(hasJesusWords(bible('He said: <span class="wj">Two</span>'))).toBe(true)
        expect(hasJesusWords(bible("Two"))).toBe(false)
        // the books of a Bible from the internet have no text yet
        expect(hasJesusWords([{}])).toBe(false)
        expect(hasJesusWords(undefined)).toBe(false)
    })
})
