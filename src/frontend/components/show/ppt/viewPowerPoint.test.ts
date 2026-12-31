import { describe, expect, it, vi } from "vitest"
import en from "../../../../../public/lang/en.json"

// the real one loads all languages of the app
vi.mock("../../../utils/language", () => ({
    translateText: (text: string, _updater: any, values: string[] = []) => text.replace(/(\w+)\.(\w+)/, (match, a, b) => (en as any)[a]?.[b] || match).replace(/\$(\d+)/g, (_match, i) => values[i - 1])
}))
vi.mock("../../helpers/media", () => ({
    getFileName: (path: string) => path.split("/").pop(),
    removeExtension: (name: string) => name.replace(/\.\w+$/, "")
}))

import { getBarWords, getLivePowerPoint, getNextIndex, getPowerPointName } from "./viewPowerPoint"

const FILE = "/files/Walking by faith.pptx"
const slides = [true, false, true, false].map((hidden) => ({
    picture: "",
    title: "",
    notes: "",
    hidden
}))

describe("the words of the bar", () => {
    it("says how many effects are left", () => {
        expect(getBarWords(3, 8, 2)).toBe("3 of 8  ·  2 more effects")
    })
    it("says one effect", () => {
        expect(getBarWords(3, 8, 1)).toBe("3 of 8  ·  1 more effect")
    })
    it("has no second part when none are left", () => {
        expect(getBarWords(8, 8, 0)).toBe("8 of 8")
    })
})

describe("the presenter view", () => {
    it("skips hidden slides for the next one", () => {
        expect(getNextIndex(slides, -1)).toBe(1)
        expect(getNextIndex(slides, 1)).toBe(3)
        expect(getNextIndex(slides, 3)).toBe(-1)
    })

    it("is on screen only when an enabled output shows this file", () => {
        const slide = { type: "ppt", id: FILE, page: 2 }
        expect(
            getLivePowerPoint(
                {
                    a: { enabled: true, out: {} },
                    b: { enabled: true, out: { slide } }
                } as any,
                FILE
            )
        ).toBe(slide)
        expect(getLivePowerPoint({ a: { enabled: false, out: { slide } } } as any, FILE)).toBe(null)
        expect(getLivePowerPoint({ a: { enabled: true, out: { slide } } } as any, "/files/News.pptx")).toBe(null)
    })

    it("uses the name in the service, or else the name of the file", () => {
        expect(getPowerPointName({ id: FILE, index: 0 }, [{ id: FILE, name: "Sermon" }])).toBe("Sermon")
        expect(getPowerPointName({ id: FILE, index: 0 }, [{ id: "other", name: "Sermon" }])).toBe("Walking by faith")
    })
})
