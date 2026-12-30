import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ setOutput: vi.fn(), refreshOut: vi.fn(), updateOut: vi.fn(), clear: vi.fn(), showScreen: vi.fn(), verses: null as any, scripture: vi.fn(), toast: vi.fn(), store: vi.fn() }))
vi.mock("../../stores", () => Object.fromEntries(["categories", "media", "outLocked", "outputs", "overlays", "showsCache", "styles"].map((id) => [id, writable({})])))
vi.mock("../../utils/common", () => ({ newToast: mocks.toast }))
vi.mock("../../utils/profile", () => ({ getAccess: () => ({}) }))
vi.mock("../bible/showVerses", () => ({ getLiveVerses: () => mocks.verses, showScreen: mocks.showScreen }))
vi.mock("../helpers/media", () => ({ getMediaStyle: () => ({}) }))
vi.mock("../helpers/output", () => ({ getActiveOutputs: (all: any) => Object.keys(all), getAllActiveOutputs: () => [{ id: "a" }, { id: "b" }], refreshOut: mocks.refreshOut, setOutput: mocks.setOutput }))
vi.mock("../helpers/showActions", () => ({ updateOut: mocks.updateOut }))
vi.mock("../helpers/shows", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return { _show: (id: string) => ({ layouts: ([layoutId]: string[]) => ({ ref: () => [(get(showsCache) as any)[id].layouts[layoutId].slides.map((data: any) => ({ id: data.id, data }))] }) }) }
})
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/history", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return {
        history: ({ newData, oldData }: any) => {
            mocks.store()
            showsCache.update((a: any) => ({ ...a, [oldData.id]: newData.data }))
        }
    }
})
vi.mock("../actions/actions", () => ({ slideHasAction: () => false }))
vi.mock("../edit/scripts/textStyle", () => ({ getSlideText: (slide: any) => slide?.items?.[0]?.text || "" }))
vi.mock("../output/clear", () => ({ clearBackground: mocks.clear }))
vi.mock("./backgroundTarget", () => ({ storeTypedWords: vi.fn() }))
vi.mock("./heldEdits", () => ({ heldMedia: writable({}), heldTimers: writable({}), heldPlaying: writable({}), heldTemplates: writable({}), heldScripture: writable(null), isHeldTemplate: () => false, releaseScripture: () => {}, forgetHidden: () => {}, getHeldOn: () => [], releaseHeld: () => {} }))
vi.mock("./itemKind", () => ({ getEditorKind: (show: any) => show.category }))
vi.mock("./templateBackgrounds", () => ({ setScriptureBackground: mocks.scripture }))

import * as stores from "../../stores"
import { applyLiveBackground, getLiveTarget } from "./liveBackground"
import { editedOutputs, startLiveState } from "./liveState"
import { getShownBackgrounds } from "./slideBackgrounds"

const { outputs, showsCache, outLocked } = stores as any
const PICTURE = { type: "media", media: { path: "/new.png", name: "new", type: "image" } } as const
const show = (category: string, data = {}) => ({
    category,
    settings: { activeLayout: "open" },
    slides: { one: { settings: {}, items: [{ text: "lamp" }] }, two: { settings: {}, items: [{ text: "river" }] } },
    layouts: { open: { slides: [{ id: "one" }] }, live: { slides: [{ id: "one" }, { id: "two" }] } },
    media: {},
    ...data
})
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))
const onScreen = async (slide: any) => {
    outputs.set({ a: { out: slide ? { slide } : {} }, b: { out: {} } })
    await tick()
}
const saved = (id: string, layoutId: string) => getShownBackgrounds((get(showsCache) as any)[id], layoutId).map((background) => background?.path || "")

startLiveState()

beforeEach(async () => {
    await onScreen(null)
    vi.clearAllMocks()
    mocks.verses = null
    mocks.scripture.mockResolvedValue(true)
    outLocked.set(false)
    showsCache.set({ hymn: show("song"), talk: show("slides"), john: show("slides", { reference: { type: "scripture" } }) })
})

describe("what a background on the screen is saved for", () => {
    const target = async (slide: any) => {
        await onScreen(slide)
        return getLiveTarget()
    }

    it("is all scripture for verses and for a scripture show", async () => {
        expect(await target({ id: "temp", scripture: {} })).toEqual({ type: "scripture", showId: "", layoutId: "" })
        expect(await target({ id: "john", layout: "live", index: 1 })).toEqual({ type: "scripture", showId: "john", layoutId: "live" })
    })
    it("is the whole song, or one slide of a presentation", async () => {
        expect(await target({ id: "hymn", layout: "live", index: 1 })).toEqual({ type: "song", showId: "hymn", layoutId: "live" })
        expect(await target({ id: "talk", layout: "live", index: 1 })).toEqual({ type: "presentation", showId: "talk", layoutId: "live", index: 1 })
    })
    it("is nothing without a slide, or for a show that was removed", async () => {
        expect(await target(null)).toEqual({ type: "screen" })
        expect(await target({ id: "gone", layout: "live", index: 0 })).toEqual({ type: "screen" })
    })
})

describe("a background dropped on the screen", () => {
    it("gives the whole song it, in the arrangement on the screen", async () => {
        await onScreen({ id: "hymn", layout: "live", index: 0 })
        await applyLiveBackground(PICTURE)

        expect(saved("hymn", "live")).toEqual(["/new.png", "/new.png"])
        expect(saved("hymn", "open")).toEqual([""])
        expect(mocks.updateOut).toHaveBeenCalledTimes(1)
    })
    it("gives only that slide of a presentation it", async () => {
        await onScreen({ id: "talk", layout: "live", index: 0 })
        await applyLiveBackground(PICTURE)
        expect(saved("talk", "live")).toEqual(["/new.png", ""])
    })
    it("leaves edited words off the screen, and does not ask to update it for the background", async () => {
        await onScreen({ id: "hymn", layout: "live", index: 0 })
        showsCache.update((a: any) => ({ ...a, hymn: { ...a.hymn, slides: { ...a.hymn.slides, one: { settings: {}, items: [{ text: "candle" }] } } } }))
        await tick()
        await applyLiveBackground(PICTURE)
        await tick()

        expect(mocks.setOutput).not.toHaveBeenCalled()
        expect(mocks.refreshOut).not.toHaveBeenCalled()
        // only the background
        expect(mocks.updateOut.mock.calls[0][6]).toBe(true)
        expect(mocks.updateOut.mock.calls[0][2][0].data).toEqual({ id: "one", background: expect.any(String) })
        expect(get(editedOutputs)).toEqual(["a"])
    })
    it("does not ask to update the screen when only the background changed", async () => {
        await onScreen({ id: "hymn", layout: "live", index: 0 })
        await applyLiveBackground(PICTURE)
        await tick()
        expect(get(editedOutputs)).toEqual([])
    })
    it("draws the slide again for a color", async () => {
        await onScreen({ id: "hymn", layout: "live", index: 0 })
        await applyLiveBackground({ type: "color", color: "#102030" })
        expect(mocks.refreshOut).toHaveBeenCalledWith(["a"])
    })
    it("is saved, and the screen stays, with locked outputs", async () => {
        await onScreen({ id: "hymn", layout: "live", index: 0 })
        outLocked.set(true)
        await applyLiveBackground(PICTURE)

        expect(saved("hymn", "live")).toEqual(["/new.png", "/new.png"])
        expect(mocks.updateOut).not.toHaveBeenCalled()
    })
    it("shows the verses again after saving it for all scripture", async () => {
        await onScreen({ id: "temp", scripture: {} })
        mocks.verses = { index: 2 }
        await applyLiveBackground(PICTURE)

        expect(mocks.scripture).toHaveBeenCalledWith(PICTURE, undefined)
        expect(mocks.showScreen).toHaveBeenCalledWith(2)
    })
    it("gives a scripture show on the screen along to all scripture", async () => {
        await onScreen({ id: "john", layout: "live", index: 0 })
        await applyLiveBackground(PICTURE)
        expect(mocks.scripture).toHaveBeenCalledWith(PICTURE, { type: "scripture", showId: "john", layoutId: "live" })
    })
    it("leaves the screen of a locked scripture show as it is", async () => {
        showsCache.update((a: any) => ({ ...a, john: { ...a.john, locked: true } }))
        await onScreen({ id: "john", layout: "live", index: 0 })
        await applyLiveBackground(PICTURE)

        expect(mocks.updateOut).not.toHaveBeenCalled()
        expect(mocks.clear).not.toHaveBeenCalled()
    })
    it("is only shown when there is no slide on the screen", async () => {
        await applyLiveBackground(PICTURE)

        expect(mocks.setOutput.mock.calls.map((call) => [call[0], call[1].path, call[3]])).toEqual([
            ["background", "/new.png", "a"],
            ["background", "/new.png", "b"]
        ])
        expect(mocks.store).not.toHaveBeenCalled()
        expect(mocks.scripture).not.toHaveBeenCalled()
    })
    it("says so for a color with no slide on the screen", async () => {
        await applyLiveBackground({ type: "color", color: "#102030" })
        expect(mocks.toast).toHaveBeenCalledWith("toast.background_not_changed")
        expect(mocks.setOutput).not.toHaveBeenCalled()
    })
})
