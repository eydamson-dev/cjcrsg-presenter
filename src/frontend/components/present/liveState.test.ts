import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ editOut: vi.fn(), updateOut: vi.fn(), clear: vi.fn(), verses: null as any, showVersesInPlace: vi.fn() }))
vi.mock("../../stores", () => ({
    ...Object.fromEntries(["media", "outLocked", "outputs", "overlays", "scriptureSettings", "showsCache", "styles", "templates", "timers"].map((id) => [id, writable({})])),
    activeTimers: writable([]),
    transitionData: writable({ text: {}, media: {} })
}))
vi.mock("../actions/actions", () => ({ slideHasAction: () => false }))
vi.mock("../bible/showVerses", () => ({ getLiveVerses: () => mocks.verses, showVersesInPlace: mocks.showVersesInPlace }))
vi.mock("../edit/scripts/textStyle", () => ({ getSlideText: (slide: any) => slide?.items?.[0]?.text || "" }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/media", () => ({ getMediaStyle: () => ({}) }))
vi.mock("../helpers/output", async () => {
    const { outputs } = (await import("../../stores")) as any
    return {
        getAllActiveOutputs: () => Object.entries(get(outputs) as any).flatMap(([id, output]: any) => (output.active === false ? [] : { id })),
        getStyleTemplate: (_slide: any, style: any, _values: any, all: any) => all?.[style?.template] || {},
        editOut: mocks.editOut
    }
})
vi.mock("../helpers/showActions", () => ({ updateOut: mocks.updateOut }))
vi.mock("../helpers/shows", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return { _show: (id: string) => ({ layouts: ([layoutId]: string[]) => ({ ref: () => [(get(showsCache) as any)[id].layouts[layoutId].slides.map((data: any) => ({ id: data.id, data }))] }) }) }
})
vi.mock("../media/video/videoPlayer", () => ({ VideoPlayer: { updateProperties: vi.fn(), changePlaying: vi.fn(), getPlaying: vi.fn(), setMuted: vi.fn() } }))
vi.mock("../output/clear", () => ({ clearBackground: mocks.clear }))

import * as stores from "../../stores"
import { editedOutputs, startLiveState } from "./liveState"

const { outLocked, outputs, overlays, scriptureSettings, showsCache, styles, templates } = stores as any
const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
// longer than the time between two updates
const update = () => wait(130)

const show = () => ({
    slides: { one: { items: [{ text: "lamp" }] }, two: { items: [{ text: "river" }] } },
    layouts: { all: { slides: [{ id: "one" }, { id: "two" }] } },
    media: { sea: { path: "/sea.mp4" } }
})
const put = async (out: any, more = {}) => {
    outputs.set({ main: { out, ...more } })
    await update()
}
const showSlide = (index = 0, more = {}) => put({ slide: { id: "hymn", layout: "all", index }, ...more })
const type = (text: string, id = "hymn") => showsCache.update((a: any) => ({ ...a, [id]: { ...a[id], slides: { ...a[id].slides, one: { items: [{ text }] } } } }))
const setSlides = (slides: any[], media = {}) => showsCache.update((a: any) => ({ ...a, hymn: { ...a.hymn, layouts: { all: { slides } }, media: { ...a.hymn.media, ...media } } }))

startLiveState()

beforeEach(async () => {
    outputs.set({ main: { out: {} } })
    outLocked.set(false)
    showsCache.set({ hymn: show(), other: show() })
    overlays.set({ logo: { items: [{ text: "logo" }] } })
    templates.set({ big: { items: [], settings: {} }, scripture: { items: [], settings: {} } })
    scriptureSettings.set({ template: "scripture", verseNumbers: true })
    styles.set({ big: { template: "big" } })
    mocks.verses = null
    await update()
    vi.resetAllMocks()
    mocks.showVersesInPlace.mockResolvedValue(true)
    // like the real one
    mocks.editOut.mockImplementation((ids: string[]) =>
        outputs.update((a: any) => {
            ids.forEach((id) => (a[id].out = { ...a[id].out, edited: (a[id].out.edited || 0) + 1 }))
            return a
        })
    )
})

describe("what is edited while it is on the screen", () => {
    it("is shown by itself, once", async () => {
        await showSlide()
        type("candle")
        await update()
        await update()
        expect(mocks.editOut.mock.calls).toEqual([[["main"]]])
        expect(get(editedOutputs)).toEqual([])
    })
    it("is shown at once for the first change, and ends with the last one", async () => {
        await showSlide()
        const seen: string[] = []
        const editOut = mocks.editOut.getMockImplementation()!
        mocks.editOut.mockImplementation((ids: string[]) => {
            seen.push((get(showsCache) as any).hymn.slides.one.items[0].text)
            editOut(ids)
        })
        for (let i = 1; i <= 15; i++) {
            type(`size ${i}`)
            await wait(10)
        }
        await update()
        expect(seen[0]).toBe("size 1")
        expect(seen[seen.length - 1]).toBe("size 15")
        // not only after the hand stops, and not every time
        expect(seen.length).toBeGreaterThan(2)
        expect(seen.length).toBeLessThan(6)
    })
    it("can be an overlay, also when it goes under the slide", async () => {
        await put({ overlays: ["logo"] })
        overlays.set({ logo: { items: [{ text: "new" }] } })
        await update()
        overlays.set({ logo: { items: [{ text: "new" }], placeUnderSlide: true } })
        await update()
        expect(mocks.editOut).toHaveBeenCalledTimes(2)
        expect(get(editedOutputs)).toEqual([])
    })
    it("can be the template of the output", async () => {
        await put({ slide: { id: "hymn", layout: "all", index: 0 } }, { style: "big" })
        templates.update((a: any) => ({ ...a, big: { items: [{ style: "color: red;" }], settings: {} } }))
        await update()
        expect(mocks.editOut.mock.calls).toEqual([[["main"]]])
        expect(get(editedOutputs)).toEqual([])
    })
    it("waits while the outputs are locked", async () => {
        await showSlide()
        outLocked.set(true)
        type("candle")
        await update()
        expect(mocks.editOut).not.toHaveBeenCalled()
        expect(get(editedOutputs)).toEqual(["main"])

        outLocked.set(false)
        await update()
        expect(mocks.editOut).toHaveBeenCalledTimes(1)
        expect(get(editedOutputs)).toEqual([])
    })
})

describe("what does not change the screen", () => {
    it("is an edit of something else, a measured size, or an output that is off", async () => {
        await showSlide()
        type("candle", "other")
        overlays.set({ logo: { items: [{ text: "new" }] } })
        templates.update((a: any) => ({ ...a, big: { items: [{}], settings: {} } }))
        showsCache.update((a: any) => ({ ...a, hymn: { ...a.hymn, slides: { ...a.hymn.slides, one: { items: [{ text: "lamp", autoFontSize: 80 }] } } } }))
        await update()
        expect(mocks.editOut).not.toHaveBeenCalled()

        await put({ slide: { id: "hymn", layout: "all", index: 0 } }, { active: false })
        type("candle")
        await update()
        expect(mocks.editOut).not.toHaveBeenCalled()
    })
    it("is a slide that is moved in the arrangement", async () => {
        await showSlide(1)
        setSlides([{ id: "two" }, { id: "one" }])
        await update()
        expect(mocks.editOut).not.toHaveBeenCalled()
        expect((get(outputs) as any).main.out.slide).toMatchObject({ index: 0, silentIndexUpdate: true })
    })
})

describe("the background of the slide on the screen", () => {
    const withLook = (style: any) => setSlides([{ id: "one", background: "sea" }, { id: "two" }], { sea: { path: "/sea.mp4", style } })

    beforeEach(async () => {
        setSlides([{ id: "one", background: "sea" }, { id: "two" }])
        await showSlide(0, { background: { path: "/sea.mp4", showId: "hymn" } })
    })

    it("gets its new look, and only that", async () => {
        withLook({ blur: 5 })
        await update()
        expect(mocks.updateOut).toHaveBeenCalledTimes(1)
        // only the background
        expect(mocks.updateOut.mock.calls[0][6]).toBe(true)
        expect(get(editedOutputs)).toEqual([])
    })
    it("does not come back with a new look when it was cleared", async () => {
        outputs.update((a: any) => ({ main: { out: { ...a.main.out, background: null } } }))
        withLook({ blur: 5 })
        await update()
        expect(mocks.updateOut).not.toHaveBeenCalled()
        expect(get(editedOutputs)).toEqual([])
    })
    it("is taken off when it is removed", async () => {
        setSlides([{ id: "one" }, { id: "two" }])
        await update()
        expect(mocks.clear).toHaveBeenCalledWith("main")
    })
    it("leaves a picture from the Media tab that is shown instead", async () => {
        outputs.update((a: any) => ({ main: { out: { ...a.main.out, background: { path: "/other.png" } } } }))
        setSlides([{ id: "one" }, { id: "two" }])
        await update()
        expect(mocks.clear).not.toHaveBeenCalled()
    })
})

describe("verses from the Bible page", () => {
    const putVerses = async () => {
        mocks.verses = { bible: "kjv", screens: [[]], index: 0 }
        await put({ slide: { id: "temp", tempItems: [], scripture: mocks.verses } })
    }
    const editTemplate = (color: string) => templates.update((a: any) => ({ ...a, scripture: { items: [{ style: `color: ${color};` }], settings: {} } }))

    it("follow their template and the settings of the verses", async () => {
        await putVerses()
        editTemplate("red")
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(1)
        scriptureSettings.update((a: any) => ({ ...a, verseNumbers: false }))
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(2)
        expect(get(editedOutputs)).toEqual([])
    })
    it("stay when another Bible is opened, which can choose another template", async () => {
        await putVerses()
        scriptureSettings.update((a: any) => ({ ...a, template: "big" }))
        await update()
        expect(mocks.showVersesInPlace).not.toHaveBeenCalled()
        expect(mocks.editOut).not.toHaveBeenCalled()
    })
    it("are shown again after a change that came while they were loading", async () => {
        await putVerses()
        let finish: (isShown: boolean) => void = () => {}
        mocks.showVersesInPlace.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
        editTemplate("red")
        await update()
        editTemplate("blue")
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(1)

        finish(true)
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(2)
    })
    it("take a look again that was used before they were cleared", async () => {
        const setNumbers = async (verseNumbers: boolean) => {
            scriptureSettings.update((a: any) => ({ ...a, verseNumbers }))
            await update()
        }
        await putVerses()
        await setNumbers(false)
        await put({})
        await setNumbers(true)
        await putVerses()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(1)

        await setNumbers(false)
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(2)
    })
    it("are tried once when the Bible can not be read, and again after unlocking", async () => {
        await putVerses()
        mocks.showVersesInPlace.mockResolvedValue(false)
        editTemplate("red")
        await update()
        outputs.update((a: any) => a)
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(1)

        outLocked.set(true)
        outLocked.set(false)
        await update()
        expect(mocks.showVersesInPlace).toHaveBeenCalledTimes(2)
    })
})
