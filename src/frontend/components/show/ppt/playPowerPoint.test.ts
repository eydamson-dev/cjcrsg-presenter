import { get, writable } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ send: vi.fn(), request: vi.fn(), openItem: vi.fn(), setOutput: (_type: string, _data: any): void => {} }))
vi.mock("../../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable({})])))
vi.mock("../../../IPC/main", () => ({ sendMain: mocks.send, requestMain: mocks.request }))
vi.mock("../../../audio/audioAnalyser", () => ({}))
vi.mock("../../../audio/audioPlayer", () => ({ AudioPlayer: { getAllPlaying: () => [] } }))
vi.mock("../../../utils/common", () => ({ isMainWindow: () => true, isOutputWindow: () => false }))
vi.mock("../../../utils/language", () => ({}))
vi.mock("../../../utils/popup", () => ({}))
vi.mock("../../../utils/request", () => ({}))
vi.mock("../../../utils/shortcuts", () => ({}))
vi.mock("../../../utils/stageTalk", () => ({ sendBackgroundToStage: vi.fn(), hasStageStreamViewers: () => false }))
vi.mock("../../../utils/startup", () => ({}))
vi.mock("../../../utils/templates", () => ({}))
vi.mock("../../actions/actions", () => ({ customActionActivation: vi.fn(), runAction: vi.fn(), runActionId: vi.fn() }))
vi.mock("../../bible/showVerses", () => ({ stepVerses: vi.fn() }))
vi.mock("../../bible/verseStyle", () => ({}))
vi.mock("../../edit/scripts/textStyle", () => ({}))
vi.mock("../../helpers/media", () => ({ getFileName: (path: string) => path.split("/").pop(), removeExtension: (name: string) => name.replace(/\.\w+$/, ""), getMediaLayerType: () => "", getMediaType: () => "", getExtension: () => "" }))
vi.mock("../../helpers/rtmpDestinations", () => ({}))
vi.mock("../../helpers/setShow", () => ({}))
vi.mock("../../helpers/show", () => ({}))
vi.mock("../../helpers/showActions", () => ({ checkActionTrigger: vi.fn(), getFewestOutputLines: () => 0, getItemWithMostLines: () => 0, updateOut: vi.fn() }))
vi.mock("../../helpers/shows", () => ({ _show: (id: string) => ({ get: (key: string) => (id === "hymn" && key === "slides" ? { first: { items: [] } } : undefined), slides: () => ({ get: () => [] }), layouts: () => ({ ref: () => [id === "hymn" ? [{ id: "first", data: {} }] : []] }) }) }))
vi.mock("../../helpers/style", () => ({}))
vi.mock("../../helpers/templateBackground", () => ({}))
vi.mock("../../media/video/videoPlayer", () => ({ VideoPlayer: { stopByOutputIds: vi.fn(), start: vi.fn(), stop: vi.fn() } }))
vi.mock("../../output/clear", () => ({ clearBackground: () => mocks.setOutput("background", null), clearSlide: () => mocks.setOutput("slide", null), clearTimers: vi.fn() }))
vi.mock("../../present/backgroundStyle", () => ({ getStyledSpeed: () => 1 }))
vi.mock("../../present/heldEdits", () => ({ releaseShownAgain: vi.fn() }))
vi.mock("../project", () => ({ openProjectItem: mocks.openItem }))

import { Main } from "../../../../types/IPC/Main"
import * as stores from "../../../stores"
import { setOutput } from "../../helpers/output"
import { OutputHelper } from "../../helpers/OutputHelper"
import { goToSlide, openingPowerPoint, powerPointSlides, readPowerPoint, receivePowerPoint, startPowerPoint } from "./playPowerPoint"

const { activePage, activeProject, activeShow, focusMode, outLocked, outputs, playingVideos, presentationApps, projects, showsCache } = stores as any

const FILE = "/files/Walking by faith.pptx"
const OTHER = "/files/News.pptx"
const items = [
    { id: "hymn", type: "show" },
    { id: FILE, type: "ppt" },
    { id: OTHER, type: "ppt" }
]
const slides = [1, 2, 3, 4].map((n) => ({ picture: `${n}.png`, title: "", notes: `Notes ${n}`, hidden: n === 3 }))

const open = (index: number) => activeShow.set({ ...items[index], index })
const slide = (output = "a") => (get(outputs) as any)[output].out?.slide
const tell = (position: number, more: object = {}, id = FILE) => receivePowerPoint({ id, stat: { state: "running", position, slides: 4, click: 0, clicks: 0, atEnd: false, ...more } })
const close = (more: object = {}, id = FILE) => receivePowerPoint({ id, stat: { state: "closed", position: 0, slides: 0 }, ...more })
/** what PowerPoint was asked for since the last time */
const asked = () => {
    const calls = mocks.send.mock.calls.map(([channel, data]) => (channel === Main.START_SLIDESHOW ? `start ${data.path} ${data.slide}` : [data.action, data.slide || data.id].filter(Boolean).join(" ")))
    mocks.send.mockClear()
    return calls
}
const settle = () => vi.advanceTimersByTimeAsync(100)
const press = async (key: "next" | "previous" | " " | "Home" | "End") => {
    await settle()
    OutputHelper.advanceOutputs(key === "next" || key === "previous" ? key : ({ key } as KeyboardEvent), "test")
    await settle()
    return asked()
}
const play = async (position = 1, more: object = {}) => {
    open(1)
    startPowerPoint(items[1])
    tell(position, more)
    await settle()
    asked()
}

mocks.setOutput = setOutput
let now = Date.now()
vi.stubGlobal("document", {})

beforeEach(() => {
    // later than the test before, as the open item is remembered for a moment
    vi.useFakeTimers({ now: (now += 60 * 1000) })
    // the one of the test before
    outLocked.set(false)
    outputs.set({ a: { enabled: true, active: true, name: "A" }, b: { enabled: true, active: true, name: "B" } })
    openingPowerPoint.set(null)
    setOutput("slide", null)

    vi.clearAllMocks()
    mocks.request.mockImplementation(async (channel: Main) => (channel === Main.POWERPOINT_READ ? { slides } : []))
    powerPointSlides.set({})
    presentationApps.set(["PowerPoint"])
    playingVideos.set([])
    activePage.set("show")
    focusMode.set(false)
    activeProject.set("service")
    projects.set({ service: { shows: items } })
    showsCache.set({ hymn: { settings: { activeLayout: "one" } } })
    open(1)
})
afterEach(() => vi.useRealTimers())

describe("start", () => {
    it("starts the open item, once for two outputs", async () => {
        for (const key of ["next", " "] as const) {
            expect(await press(key)).toEqual([`start ${FILE} 1`])
            openingPowerPoint.set(null)
        }
    })
    it("is on the screen when PowerPoint has started, with the pictures when they are read", async () => {
        setOutput("slide", { id: "hymn", layout: "one", index: 0 })
        startPowerPoint(items[1], 2)
        expect(asked()).toEqual([`start ${FILE} 2`])
        expect(slide().id).toBe("hymn")

        tell(2, { clicks: 3, click: 1 })
        expect(slide()).toMatchObject({ type: "ppt", id: FILE, name: "Walking by faith", page: 1, pages: 4, powerPoint: { picture: "", effectsLeft: 2 } })
        await settle()
        // the third is hidden
        expect(slide("b").powerPoint).toEqual({ picture: "2.png", nextPicture: "4.png", notes: "Notes 2", nextNotes: "Notes 4", effectsLeft: 2 })
        expect(asked()).toEqual([])
    })
    it("ignores a press until it is there", async () => {
        await press("next")
        expect(await press("next")).toEqual([])
    })
    it("does not come after something else was shown meanwhile", async () => {
        await press("next")
        setOutput("slide", { id: "hymn", layout: "one", index: 0 })
        expect(asked()).toEqual([`stop ${FILE}`])
        tell(1)
        expect(slide().id).toBe("hymn")
    })
    it("leaves what is on the screen when the file is missing", async () => {
        await play(2)
        startPowerPoint(items[2])
        close({ error: "missing" }, OTHER)
        expect(slide().id).toBe(FILE)
        expect(get(openingPowerPoint)).toBe(null)

        startPowerPoint(items[2])
        close({ error: "failed" }, OTHER)
        expect(slide()).toBe(null)
    })
    it("takes the place of another PowerPoint, which needs no stop", async () => {
        await play(2)
        startPowerPoint(items[2])
        tell(1, {}, OTHER)
        expect(asked()).toEqual([`start ${OTHER} 1`])
        expect([slide().id, slide("b").id]).toEqual([OTHER, OTHER])
    })
})

describe("locked while one is opening", () => {
    it("does not come on the screen", async () => {
        setOutput("slide", { id: "hymn", layout: "one", index: 0 })
        startPowerPoint(items[1])
        asked()
        outLocked.set(true)
        expect(asked()).toEqual(["stop"])
        expect(get(openingPowerPoint)).toBe(null)

        tell(1)
        expect(slide().id).toBe("hymn")
    })
    it("leaves the picture of the one before, and the next press brings it back", async () => {
        await play(2)
        outputs.update((a: any) => ((a.a.out.slide.screen = { id: "window" }), a))
        startPowerPoint(items[2])
        asked()
        outLocked.set(true)
        expect(asked()).toEqual(["stop"])
        tell(3)
        expect(slide()).toMatchObject({ id: FILE, page: 1 })
        expect(slide().screen).toBeUndefined()

        outLocked.set(false)
        expect(await press("next")).toEqual([`start ${FILE} 2`])
        tell(2)
        expect(await press("next")).toEqual(["next"])
    })
    it("reads the file again when it starts again, as it can have been changed", async () => {
        await play(2)
        startPowerPoint(items[2])
        outLocked.set(true)
        outLocked.set(false)
        const changed = slides.map((a) => ({ ...a, notes: `New ${a.notes}` }))
        mocks.request.mockImplementation(async (channel: Main) => (channel === Main.POWERPOINT_READ ? { slides: changed } : []))
        await press("next")
        tell(2)
        await settle()
        expect(slide().powerPoint.notes).toBe("New Notes 2")
    })
})

describe("the window of PowerPoint", () => {
    it("is looked for again when it is shown in another way", async () => {
        const windows = [{ id: "full", name: "PowerPoint - News" }]
        mocks.request.mockImplementation(async (channel: Main) => (channel === Main.POWERPOINT_READ ? { slides } : windows))
        await play(2, {})
        const state = (screen: boolean) => receivePowerPoint({ id: FILE, screen, windowName: "News", stat: { state: "running", position: 2, slides: 4, click: 0, clicks: 0 } })
        state(true)
        await settle()
        expect(slide().screen.id).toBe("full")

        windows[0] = { id: "window", name: "PowerPoint - News" }
        state(false)
        await settle()
        expect(slide().screen.id).toBe("window")
    })
})

describe("Next and Back", () => {
    it("is one step for two outputs, and no press is lost", async () => {
        await play(2)
        expect(await press("next")).toEqual(["next"])
        expect(await press(" ")).toEqual(["next"])
        expect(await press("previous")).toEqual(["previous"])
    })
    it("goes to the item before from the start, but first takes back an effect", async () => {
        await play(1, { clicks: 2, click: 1 })
        expect(await press("previous")).toEqual(["previous"])
        tell(1, { clicks: 2 })
        expect(await press("previous")).toEqual([])
        expect(mocks.openItem).toHaveBeenCalledWith("service", 0)
    })
    it("goes to the next item only after the last effect", async () => {
        await play(4, { clicks: 1 })
        expect(await press("next")).toEqual(["next"])
        expect(mocks.openItem).not.toHaveBeenCalled()

        tell(4, { clicks: 1, click: 1, atEnd: true })
        expect(slide().powerPoint).toMatchObject({ nextPicture: "", effectsLeft: 0 })
        expect(await press("next")).toEqual([])
        expect(mocks.openItem).toHaveBeenCalledTimes(1)
        expect(mocks.openItem).toHaveBeenCalledWith("service", 2)
        expect(slide().id).toBe(FILE)
    })
    it("does nothing while locked", async () => {
        await play(2)
        outLocked.set(true)
        expect([...(await press("next")), ...(await press("previous")), ...(await press("Home"))]).toEqual([])
        goToSlide(3)
        startPowerPoint(items[2])
        expect(asked()).toEqual([])
    })
    it("goes to a slide, and to both ends", async () => {
        await play(2)
        startPowerPoint(items[1], 4)
        goToSlide(1)
        expect(asked()).toEqual(["goto 4", "first"])
        expect(await press("Home")).toEqual(["first"])
        expect(await press("End")).toEqual(["goto 4"])
    })
    it("comes to an output that was selected later", async () => {
        outputs.update((a: any) => ({ ...a, b: { ...a.b, active: false } }))
        await play(2)
        expect(slide("b")).toBeFalsy()
        outputs.update((a: any) => ({ a: { ...a.a, active: false }, b: { ...a.b, active: true } }))
        expect(await press("next")).toEqual([])
        expect(slide("b")).toMatchObject({ id: FILE, page: 1 })

        setOutput("slide", null)
        startPowerPoint(items[1], 4)
        expect(asked()).toEqual(["goto 4"])
        expect(slide("b").id).toBe(FILE)
    })
})

describe("a file that is changed while it plays", () => {
    it("goes over to it, but only when the outputs are not locked", async () => {
        await play(2)
        const changed = () => receivePowerPoint({ id: FILE, changed: true, stat: { state: "running", position: 2, slides: 4 } })
        outLocked.set(true)
        changed()
        expect(asked()).toEqual([])
        outLocked.set(false)
        changed()
        expect(asked()).toEqual([`renew ${FILE}`])
        // one that was stopped
        setOutput("slide", null)
        asked()
        changed()
        expect(asked()).toEqual([])
    })
    it("has the new pictures and notes, also of the next slide", async () => {
        await play(1)
        await settle()
        const changed = slides.map((a) => ({ ...a, picture: `new ${a.picture}`, notes: `New ${a.notes}` }))
        receivePowerPoint({ id: FILE, slides: changed, stat: { state: "running", position: 1, slides: 4 } })
        expect(slide("b").powerPoint).toMatchObject({ picture: "new 1.png", nextPicture: "new 2.png", notes: "New Notes 1", nextNotes: "New Notes 2" })
        expect((get(powerPointSlides) as any)[FILE].slides).toEqual(changed)
        expect(get(stores.presentationData as any)).not.toHaveProperty("slides")
        expect(asked()).toEqual([])
    })
    it("shows the window of the new show, and not the one the user works in", async () => {
        const windows = [
            { id: "user", name: "PowerPoint course.pptx - PowerPoint" },
            { id: "old", name: "PowerPoint Slide Show - rad1.pptx" }
        ]
        mocks.request.mockImplementation(async (channel: Main) => (channel === Main.POWERPOINT_READ ? { slides } : windows))
        await play(2)
        const state = (windowName: string) => receivePowerPoint({ id: FILE, windowName, stat: { state: "running", position: 2, slides: 4 } })
        state("rad1.pptx")
        await settle()
        expect(slide().screen.id).toBe("old")

        windows[1] = { id: "new", name: "PowerPoint Slide Show - PowerPoint course.pptx" }
        state("PowerPoint course.pptx")
        await settle()
        expect(slide().screen.id).toBe("new")
    })
})

describe("another item", () => {
    it("goes on when a song or another PowerPoint is opened", async () => {
        await play(2)
        for (const index of [0, 2]) {
            open(index)
            expect(await press("next")).toEqual(["next"])
        }
        expect(slide().id).toBe(FILE)
    })
    it("shows the open song after the end, and with space at once", async () => {
        await play(2)
        open(0)
        expect(await press(" ")).toEqual([`stop ${FILE}`])
        expect(slide().id).toBe("hymn")

        await play(4, { atEnd: true })
        open(0)
        expect(await press("next")).toEqual([`stop ${FILE}`])
        expect(slide().id).toBe("hymn")
    })
    it("stops once when it is replaced or cleared", async () => {
        const others: [string, any][] = [
            ["slide", { id: "hymn", layout: "one", index: 0 }],
            ["background", { path: "sky.jpg", type: "image" }],
            ["slide", null]
        ]
        for (const [type, data] of others) {
            await play(2)
            setOutput(type, data)
            expect(asked()).toEqual([`stop ${FILE}`])
            expect(slide()?.type).not.toBe("ppt")
        }
    })
    it("goes on while one output still shows it, and with an overlay", async () => {
        await play(2)
        setOutput("overlays", ["clock"])
        setOutput("slide", null, false, "a")
        expect(asked()).toEqual([])
        setOutput("slide", null, false, "b")
        expect(asked()).toEqual([`stop ${FILE}`])
    })
})

describe("what PowerPoint tells", () => {
    it("is taken off when the show was closed there", async () => {
        await play(2)
        close()
        expect([slide(), slide("b")]).toEqual([null, null])
        expect(asked()).toEqual([])
    })
    it("changes the outputs only when something is new", async () => {
        await play(2)
        const changed = vi.fn()
        const stop = outputs.subscribe(changed)
        changed.mockClear()
        tell(2)
        expect(changed).not.toHaveBeenCalled()
        tell(2, { clicks: 1 })
        expect(changed).toHaveBeenCalledTimes(1)
        stop()
    })
    it("finds the window to take the picture of, and keeps it", async () => {
        let windows = [{ id: "1", name: "faith.pptx - Editor" }]
        mocks.request.mockImplementation(async (channel: Main) => (channel === Main.GET_WINDOWS ? windows : { slides }))
        startPowerPoint(items[1])
        const stat = { state: "running", position: 1, slides: 4 }
        windows = []
        receivePowerPoint({ id: FILE, stat, windowName: "faith.pptx" })
        await settle()
        expect(slide().screen).toBe(undefined)

        windows = [
            { id: "1", name: "faith.pptx - Editor" },
            { id: "2", name: "PowerPoint Slide Show - faith.pptx" }
        ]
        receivePowerPoint({ id: FILE, stat, windowName: "faith.pptx" })
        await settle()
        receivePowerPoint({ id: FILE, stat: { ...stat, position: 2 }, windowName: "faith.pptx" })
        expect(slide("b")).toMatchObject({ page: 1, screen: { id: "2" } })
    })
    it("reads a file again when it is asked for, but not while it plays", async () => {
        await Promise.all([readPowerPoint(FILE), readPowerPoint(FILE)])
        expect(mocks.request).toHaveBeenCalledTimes(1)
        mocks.request.mockResolvedValue({ error: "missing" })
        expect(await readPowerPoint(FILE)).toEqual({ error: "missing" })

        mocks.request.mockResolvedValue({ slides })
        await play(1)
        mocks.request.mockClear()
        expect(await readPowerPoint(FILE)).toEqual({ slides })
        expect(mocks.request).not.toHaveBeenCalled()
    })
})
