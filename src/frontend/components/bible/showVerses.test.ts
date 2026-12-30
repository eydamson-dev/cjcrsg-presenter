import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ play: vi.fn(), load: vi.fn(), perScreen: 2, fits: true }))
vi.mock("../../stores", () => Object.fromEntries(["activeScripture", "drawerTabsData", "outLocked", "outputs", "scriptures", "styles"].map((id) => [id, writable({})])))
vi.mock("../../utils/common", () => ({ wait: () => new Promise(() => {}) }))
vi.mock("../helpers/output", () => ({
    getActiveOutputs: (outputs: any) => Object.keys(outputs),
    getAllActiveOutputs: () => [{ id: "a" }, { id: "b" }],
    getCurrentStyle: () => ({}),
    getOutputResolution: () => ({}),
    percentageStylePos: (style: string) => style,
    setTemplateStyle: (_slide: any, _style: any, items: any) => items
}))
vi.mock("../drawer/bible/scripture", () => ({
    loadJsonBible: mocks.load,
    playScripture: mocks.play,
    getScriptureSlidesNew: async ({ selectedVerses }: any) => ({ slides: [[{ lines: [{}], verses: selectedVerses.flat().length }]], slideDynamicValues: [{}] })
}))
vi.mock("./fitVerses", () => ({ SMALLEST_LETTERS: 0.75, SIZE_STEP: 6, loadFonts: async () => {}, isTextBox: () => true, fitsOnScreen: (items: any[], ratio: number) => (ratio === 1 ? mocks.fits : items.every((a) => a.verses <= mocks.perScreen)) }))

import * as stores from "../../stores"
import { getLiveVerses, showScreen, showVerses, showVersesInPlace, stepVerses } from "./showVerses"

const { activeScripture, drawerTabsData, outLocked, outputs } = stores as any
const john = (...verses: number[]) => verses.map((verse) => ({ book: 43, chapter: 3, verse }))
const live = () => getLiveVerses(get(outputs) as any)
const onScreen = () =>
    live()
        ?.screens[live()!.index].map((a) => `${a.chapter}:${a.verse}`)
        .join(" ")
const settle = () => new Promise((resolve) => setTimeout(resolve))

// John with 36 verses in chapter 3 (30 and 31 are one), and 2 in chapter 4
const verses = (length: number) => Array.from({ length }, (_, i) => ({ number: i + 1, ...(length > 30 && i === 29 && { endNumber: 31 }) })).filter((a) => length < 30 || a.number !== 31)
const chapters = [
    { number: 3, verses: verses(36) },
    { number: 4, verses: verses(2) }
]
const book = { index: 0, number: 43, data: { chapters }, getChapter: async (number: number) => ({ data: chapters.find((a) => a.number === number) }) }

beforeEach(() => {
    vi.clearAllMocks()
    mocks.perScreen = 2
    mocks.fits = true
    mocks.load.mockResolvedValue({ data: { books: [{ number: 43 }] }, getBook: async () => book })
    mocks.play.mockImplementation(async ({ scripture, isStale }: any) => {
        await settle()
        if (isStale()) return false
        outputs.set({ a: { out: { slide: { id: "temp", scripture } } }, b: { out: { slide: { id: "temp", scripture } } } })
        return true
    })
    outLocked.set(false)
    outputs.set({ a: {}, b: {} })
    drawerTabsData.set({ scripture: { activeSubTab: "kjv" } })
    activeScripture.set({ reference: { book: 43, chapters: [3], verses: [["14", "7", "16_1"]] } })
})

describe("verses on the screen", () => {
    it("splits, shows the first screen and tells the stage what comes next", async () => {
        expect(await showVerses(john(16, 17, 18, 19, 20))).toBe(true)
        expect(live()).toEqual({ bible: "kjv", index: 0, screens: [john(16, 17), john(18, 19), john(20)] })
        const { next, previous } = mocks.play.mock.calls[0][0]
        expect(next.map((a: any) => a.verses)).toEqual([[[18, 19]], [[20]], [[21]]])
        expect(previous.map((a: any) => a.verses)).toEqual([[[15]], [[14]], [[13]]])
    })
    it("goes through the screens, then one verse at a time", async () => {
        await showVerses(john(7, 14, 16))
        const seen: any[] = []
        for (const next of [true, true, false, true, true]) {
            await stepVerses(next)
            seen.push(onScreen())
        }
        expect(seen).toEqual(["3:16", "3:17", "3:16", "3:17", "3:18"])

        await showVerses(john(7, 14, 16))
        await stepVerses(false)
        expect(onScreen()).toBe("3:6")
    })
    it("goes into the next chapter, and stops at the end", async () => {
        await showVerses(john(36))
        await stepVerses(true)
        expect(onScreen()).toBe("4:1")
        await stepVerses(true)
        expect(await stepVerses(true)).toBe(false)
        expect(onScreen()).toBe("4:2")
    })
    it("knows two verses in one", async () => {
        await showVerses(john(31, 99))
        expect(onScreen()).toBe("3:30")
        expect(mocks.play.mock.calls[0][0].reference.verses).toEqual([["30-31"]])
        await stepVerses(true)
        expect(onScreen()).toBe("3:32")
    })
    it("steps once for all outputs, and loses no step", async () => {
        await showVerses(john(1))
        stepVerses(true)
        stepVerses(true)
        await Promise.resolve()
        await stepVerses(true)
        expect(onScreen()).toBe("3:3")
    })
    it("shows the selected verses when there are none on the screen", async () => {
        expect(await stepVerses(false)).toBe(false)
        await Promise.resolve()
        await stepVerses(true)
        expect(live()?.screens.flat()).toEqual(john(7, 14, 16))
    })
    it("shows another screen", async () => {
        await showVerses(john(16, 17, 18))
        await showScreen(1)
        expect(onScreen()).toBe("3:18")
        expect(await showScreen(5)).toBe(false)
    })
    it("shows the same verses in place, and a step of the user goes on", async () => {
        await showVerses(john(1, 2, 3))
        mocks.play.mockClear()
        const again = showVersesInPlace()
        const step = stepVerses(true)
        expect(await Promise.all([again, step])).toEqual([true, true])
        expect(mocks.play.mock.calls.map(([verses]: any) => verses.again)).toEqual(["look", undefined])
        expect(onScreen()).toBe("3:3")

        await showVersesInPlace(true)
        expect(mocks.play.mock.calls[2][0]).toMatchObject({ again: "background", scripture: { index: 1 } })
        outputs.set({ a: {}, b: {} })
        expect(await showVersesInPlace()).toBe(false)
    })
    it("does nothing when the output is locked, also while it is loading", async () => {
        outLocked.set(true)
        expect(await showVerses(john(1))).toBe(false)
        outLocked.set(false)
        const showing = showVerses(john(1))
        await Promise.resolve()
        outLocked.set(true)
        expect(await showing).toBe(false)
        expect(live()).toBeNull()
    })
    it("does not show a late answer", async () => {
        const first = showVerses(john(1))
        expect(await showVerses(john(5))).toBe(true)
        expect(await first).toBe(false)
        expect(onScreen()).toBe("3:5")

        const step = stepVerses(true)
        await Promise.resolve()
        outputs.set({ a: {}, b: {} })
        expect(await step).toBe(false)
        expect(live()).toBeNull()
    })
    it("survives a Bible that does not load", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        mocks.load.mockRejectedValue(new Error("offline"))
        expect(await showVerses(john(1))).toBe(false)
        mocks.load.mockResolvedValue(null)
        expect(await showVerses(john(1))).toBe(false)
    })
    it("makes the letters smaller only when the text does not fit", async () => {
        await showVerses(john(1))
        const { prepare } = mocks.play.mock.calls[0][0]
        const getFits = () => {
            const slide: any = { tempItems: [{ lines: [{}] }, { lines: [{}], textFit: "growToFit" }] }
            prepare(slide)
            return slide.tempItems.map((a: any) => a.textFit)
        }
        expect(getFits()).toEqual([undefined, "growToFit"])
        mocks.fits = false
        expect(getFits()).toEqual(["shrinkToFit", "growToFit"])
    })
})
