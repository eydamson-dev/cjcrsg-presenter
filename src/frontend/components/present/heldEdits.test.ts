import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const player = vi.hoisted(() => ({ updateProperties: vi.fn(), changePlaying: vi.fn(), getPlaying: vi.fn(), setMuted: vi.fn() }))
const refreshOut = vi.hoisted(() => vi.fn())
const verses = vi.hoisted(() => ({ live: null as any, showScreen: vi.fn() }))
vi.mock("../../stores", () => ({ ...Object.fromEntries(["media", "outLocked", "outputs", "overlays", "scriptureSettings", "showsCache", "styles", "templates", "timers"].map((id) => [id, writable({})])), activeTimers: writable([]), transitionData: writable({ text: {}, media: {} }) }))
vi.mock("../actions/actions", () => ({ slideHasAction: () => false }))
vi.mock("../bible/showVerses", () => ({ getLiveVerses: () => verses.live, showScreen: verses.showScreen }))
vi.mock("../edit/scripts/textStyle", () => ({ getSlideText: () => "" }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/media", () => ({ getMediaStyle: () => ({ filter: "", flipped: false, speed: "1", style: "" }) }))
vi.mock("../helpers/output", async () => {
    const { outputs } = (await import("../../stores")) as any
    return { getAllActiveOutputs: () => Object.keys(get(outputs) as any).map((id) => ({ id })), getStyleTemplate: (_slide: any, style: any, _values: any, all: any) => style?.testTemplate || all?.[style?.templateScripture] || {}, refreshOut }
})
vi.mock("../helpers/showActions", () => ({ updateOut: vi.fn() }))
vi.mock("../helpers/shows", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return { _show: (id: string) => ({ layouts: ([layoutId]: string[]) => ({ ref: () => [(get(showsCache) as any)[id].layouts[layoutId].slides.map((data: any) => ({ id: data.id, data }))] }) }) }
})
vi.mock("../media/video/videoPlayer", () => ({ VideoPlayer: player }))
vi.mock("../output/clear", () => ({ clearBackground: vi.fn() }))

import * as stores from "../../stores"
import { changeHeldTimer, editMedia, editPlaying, editScriptureChoice, editTemplates, editTimer, heldMedia, heldPlaying, heldScripture, heldTemplates, heldTimers, releaseHeld, releaseShownAgain, shownMedia, shownScripture, shownTemplates, shownTimers } from "./heldEdits"
import { editedOutputs, startLiveState, updateScreen } from "./liveState"

const { activeTimers, media, outLocked, outputs, overlays, scriptureSettings, showsCache, styles, templates, timers } = stores as any
const FILE = "/sea.mp4"
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))
const showFile = (background = {}) => outputs.set({ main: { enabled: true, out: { background: { path: FILE, filter: "old", flipped: true, ...background } } } })
const showSlide = (index = 0) => outputs.set({ main: { enabled: true, out: { slide: { id: "talk", layout: "all", index } } } })
const setFilter = (filter: string) => editMedia(FILE, (file) => void (file.filter = filter))
const setStart = (start: number) => editTimer("t", (timer) => void (timer.start = start))

startLiveState()

beforeEach(async () => {
    outputs.set({})
    heldMedia.set({})
    heldTimers.set({})
    heldPlaying.set({})
    heldTemplates.set({})
    heldScripture.set(null)
    verses.live = null
    activeTimers.set([])
    outLocked.set(false)
    overlays.set({ clock: { items: [{ type: "timer", timer: { id: "t" } }] } })
    styles.set({})
    showsCache.set({
        talk: {
            slides: {
                a: {
                    items: [
                        { type: "timer", timer: { id: "t" } },
                        { type: "media", src: FILE }
                    ]
                },
                b: { items: [] }
            },
            layouts: { all: { slides: [{ id: "a" }, { id: "b" }] } }
        }
    })
    media.set({ [FILE]: { filter: "old", flipped: true } })
    timers.set({ t: { name: "Start", type: "counter", start: 300, end: 0 } })
    await tick()
    vi.clearAllMocks()
})

describe("a file that is edited", () => {
    it("keeps its first old settings on the screen", () => {
        showFile()
        setFilter("new")
        setFilter("newer")
        expect(get(heldMedia)).toEqual({ [FILE]: { filter: "old", flipped: true } })
        expect(get(shownMedia)[FILE].filter).toBe("old")
        expect((get(media) as any)[FILE].filter).toBe("newer")
        expect(player.updateProperties).not.toHaveBeenCalled()
    })
    it("does not wait when it is not on the screen, or when it is changed back", () => {
        setFilter("new")
        expect(get(heldMedia)).toEqual({})

        showFile()
        setFilter("newer")
        setFilter("new")
        expect(get(heldMedia)).toEqual({})
    })
    it("is also found in a slide, a style and a template", () => {
        const isHeld = (output: any) => {
            heldMedia.set({})
            outputs.set({ main: { enabled: true, ...output } })
            setFilter(String(Math.random()))
            return FILE in get(heldMedia)
        }
        styles.set({ picture: { backgroundImage: FILE }, template: { testTemplate: { settings: { backgroundPath: FILE } } } })
        expect(isHeld({ out: { slide: { id: "talk", layout: "all", index: 0 } } })).toBe(true)
        expect(isHeld({ out: { slide: { id: "talk", layout: "all", index: 1 } } })).toBe(false)
        expect(isHeld({ out: { slide: { id: "temp", tempItems: [{ type: "media", src: FILE }] } } })).toBe(true)
        expect(isHeld({ style: "picture" })).toBe(true)
        expect(isHeld({ style: "template" })).toBe(true)
    })
    it("is not held for a change that goes straight to the store", () => {
        showFile()
        media.update((a: any) => ({ ...a, [FILE]: { filter: "new" } }))
        expect(get(heldMedia)).toEqual({})
        expect(get(shownMedia)[FILE].filter).toBe("new")
    })
    it("gives the background the new settings, without the removed ones and the style of the file", () => {
        showFile({ style: { dim: 40 } })
        editMedia(FILE, () => ({ filter: "new", speed: "2", style: "border: 1px;", tags: ["a"] }))
        releaseHeld()
        expect(get(heldMedia)).toEqual({})
        expect(get(shownMedia)[FILE].filter).toBe("new")
        expect((get(outputs) as any).main.out.background).toEqual({ path: FILE, filter: "new", speed: "2", style: { dim: 40 } })
        expect(player.updateProperties).toHaveBeenCalledWith(FILE)
    })
    it("has its new settings when it is put on the screen again", () => {
        showFile()
        setFilter("new")
        releaseShownAgain("background", { path: "/other.png" }, ["main"])
        expect(get(shownMedia)[FILE].filter).toBe("old")
        releaseShownAgain("background", { path: FILE }, ["main"])
        expect(get(shownMedia)[FILE].filter).toBe("new")
    })
})

describe("Repeat and Sound of a video in the service", () => {
    it("wait for Update screen, which changes the playing video", async () => {
        showFile({ muted: true, loop: false })
        player.getPlaying.mockReturnValue({ speed: 1 })
        await tick()
        editPlaying(FILE, { muted: false })
        editPlaying(FILE, { loop: true })
        await tick()
        expect(get(editedOutputs)).toEqual(["main"])
        expect(player.setMuted).not.toHaveBeenCalled()

        updateScreen()
        await tick()
        expect((get(outputs) as any).main.out.background).toMatchObject({ muted: false, loop: true })
        expect(player.setMuted).toHaveBeenCalledWith(FILE, "main", false)
        expect(player.changePlaying).toHaveBeenCalledWith(FILE, "main", true, 1)
        expect(get(editedOutputs)).toEqual([])
    })
    it("do not wait when changed back, off the screen, or behind a song", () => {
        showFile({ muted: true })
        editPlaying(FILE, { muted: false })
        editPlaying(FILE, { muted: true })
        expect(get(heldPlaying)).toEqual({})

        showFile({ showId: "talk" })
        editPlaying(FILE, { muted: false })
        outputs.set({})
        editPlaying(FILE, { loop: true })
        expect(get(heldPlaying)).toEqual({})
    })
})

describe("a timer that is edited", () => {
    it("keeps its old settings on the screen until it is released", () => {
        showSlide()
        setStart(600)
        setStart(900)
        expect([get(shownTimers).t.start, (get(timers) as any).t.start]).toEqual([300, 900])
        releaseHeld(["t"])
        expect(get(shownTimers).t.start).toBe(900)
    })
    it("does not wait on another slide, and has its new time when its slide is shown again", () => {
        showSlide(1)
        setStart(600)
        expect(get(heldTimers)).toEqual({})

        showSlide(0)
        setStart(900)
        releaseShownAgain("slide", { id: "talk", layout: "all", index: 0 }, ["main"])
        expect(get(shownTimers).t.start).toBe(900)
    })
    it("still waits when another overlay is taken off", () => {
        outputs.set({ main: { enabled: true, out: { overlays: ["clock", "logo"] } } })
        setStart(600)
        releaseShownAgain("overlays", ["clock"], ["main"])
        expect(get(shownTimers).t.start).toBe(300)
    })
    it("goes on when it is running, with its new colors", () => {
        showSlide()
        activeTimers.set([{ id: "t", type: "counter", start: 300, end: 0, currentTime: 120 }])
        editTimer("t", (timer) => ({ ...timer, start: 600, overflow: true }))
        releaseHeld()
        expect(get(activeTimers)).toEqual([{ id: "t", type: "counter", start: 300, end: 0, currentTime: 120, overflow: true }])
    })
    it("shows a change from the API at once, and the edited time still waits", () => {
        showSlide()
        setStart(600)
        changeHeldTimer("t", { end: 60 })
        expect(get(shownTimers).t).toMatchObject({ start: 300, end: 60 })
    })
})

describe("Update screen", () => {
    it("is on for an output with only a file, and does not draw it again", async () => {
        showFile()
        await tick()
        expect(get(editedOutputs)).toEqual([])

        setFilter("new")
        await tick()
        expect(get(editedOutputs)).toEqual(["main"])

        updateScreen()
        await tick()
        expect(get(editedOutputs)).toEqual([])
        expect((get(outputs) as any).main.out.background.filter).toBe("new")
        expect(refreshOut).not.toHaveBeenCalled()
    })
    it("still waits for a timer that was removed from the slide on the screen", async () => {
        showSlide()
        await tick()
        setStart(600)
        showsCache.update((a: any) => ({ ...a, talk: { ...a.talk, slides: { ...a.talk.slides, a: { items: [] } } } }))
        await tick()
        setStart(900)
        expect(get(shownTimers).t.start).toBe(300)

        updateScreen()
        expect(refreshOut).toHaveBeenCalledWith(["main"])
    })
    it("does nothing while the outputs are locked", async () => {
        showFile()
        setFilter("new")
        await tick()
        outLocked.set(true)
        updateScreen()
        expect(get(shownMedia)[FILE].filter).toBe("old")
    })
})

describe("the look of scripture", () => {
    const VERSES = { id: "temp", tempItems: [{ lines: [] }], scripture: {} }
    const john = { reference: { type: "scripture" }, slides: { a: { items: [] } }, layouts: { all: { slides: [{ id: "a" }] } } }
    const show = (...slides: any[]) => outputs.set(Object.fromEntries(slides.map(([slide, style], i) => [`out${i}`, { enabled: true, style, out: { slide } }])))
    const setColor = (color: string, ids = ["scripture"]) => editTemplates(ids, (template) => ({ ...template, settings: { backgroundColor: color }, modified: Math.random() }))
    const getColors = (id = "scripture") => [(get(shownTemplates) as any)[id].settings.backgroundColor, (get(templates) as any)[id].settings.backgroundColor]

    beforeEach(() => {
        const template = () => ({ name: "", items: [], settings: { backgroundColor: "old" } })
        templates.set({ scripture: template(), own: template(), other: template() })
        scriptureSettings.set({ template: "scripture" })
        styles.set({ own: { templateScripture: "own" } })
        showsCache.update((a: any) => ({ ...a, john }))
        // like "setOutput"
        verses.showScreen.mockImplementation(async () => {
            releaseShownAgain("slide", VERSES, ["out0"])
            return true
        })
    })

    it("waits only while scripture is on the screen", () => {
        setColor("new")
        expect(getColors()).toEqual(["new", "new"])
        show([{ id: "talk", layout: "all", index: 0 }])
        setColor("newer")
        editScriptureChoice("other")
        expect([get(heldTemplates), get(heldScripture)]).toEqual([{}, null])
        editScriptureChoice("scripture")

        show([VERSES])
        setColor("newest")
        expect(getColors()).toEqual(["newer", "newest"])
        setColor("newer")
        expect(get(heldTemplates)).toEqual({})
    })
    it("waits in a show only when the output has its own template", () => {
        const slide = { id: "john", layout: "all", index: 0 }
        show([slide])
        setColor("new", ["scripture", "own"])
        expect(get(heldTemplates)).toEqual({})
        show([slide, "own"])
        setColor("newer", ["scripture", "own"])
        expect(Object.keys(get(heldTemplates))).toEqual(["own"])
    })
    it("keeps the chosen template, until it is chosen back", () => {
        show([VERSES])
        editScriptureChoice("other")
        editScriptureChoice("own")
        expect([get(shownScripture), (get(scriptureSettings) as any).template]).toEqual(["scripture", "own"])
        editScriptureChoice("scripture")
        expect(get(heldScripture)).toBe(null)
    })
    it("shows the same verses again on all outputs, and draws them where nothing else changed", async () => {
        verses.live = { index: 2 }
        show([VERSES], [VERSES, "own"])
        setColor("new", ["scripture", "own"])
        await tick()
        expect(get(editedOutputs)).toEqual(["out0", "out1"])

        verses.showScreen.mockImplementationOnce(async () => {
            releaseShownAgain("slide", VERSES, ["out0", "out1"])
            outputs.update((a: any) => ({ ...a, out0: { ...a.out0, out: { slide: { ...VERSES, tempItems: [] } } } }))
            return true
        })
        updateScreen()
        await tick()
        expect(verses.showScreen).toHaveBeenCalledWith(2)
        expect(refreshOut.mock.calls).toEqual([[["out1"]]])
        expect([getColors(), getColors("own")]).toEqual([
            ["new", "new"],
            ["new", "new"]
        ])
        expect(get(editedOutputs)).toEqual([])
    })
    it("still waits when the verses could not be shown", async () => {
        verses.live = { index: 0 }
        show([VERSES])
        setColor("new")
        await tick()
        verses.showScreen.mockResolvedValueOnce(false)
        updateScreen()
        await tick()
        expect(getColors()).toEqual(["old", "new"])
        expect(get(editedOutputs)).toEqual(["out0"])
    })
    it("draws a scripture of the service again", async () => {
        show([{ id: "john", layout: "all", index: 0 }, "own"])
        await tick()
        setColor("new", ["own"])
        await tick()
        updateScreen()
        expect(getColors("own")).toEqual(["new", "new"])
        expect(refreshOut).toHaveBeenCalledWith(["out0"])
        expect(verses.showScreen).not.toHaveBeenCalled()
    })
})
