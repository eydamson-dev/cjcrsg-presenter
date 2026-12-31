import fs from "fs"
import os from "os"
import path from "path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

// with the stand-in as PowerPoint, in a process of its own as in the app
const mocks = vi.hoisted(() => {
    process.env.CJCRSG_POWERPOINT = "stand-in"
    return { displays: [] as any[], outputs: {} as { [id: string]: any }, sent: [] as { id: string; value: any }[], quit: [] as (() => void)[], focused: 0, cache: "", isLocked: false, idle: 60, control: (_: any) => {} }
})

vi.mock("electron", () => ({
    app: { isPackaged: false, getAppPath: () => process.cwd(), once: (_: string, run: () => void) => mocks.quit.push(run), off: (_: string, run: () => void) => (mocks.quit = mocks.quit.filter((a) => a !== run)) },
    screen: { getAllDisplays: () => mocks.displays },
    powerMonitor: { getSystemIdleTime: () => mocks.idle }
}))
vi.mock("../..", () => ({ isWindows: false, getMainWindow: () => ({ getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), isMinimized: () => false, focus: () => mocks.focused++ }) }))
vi.mock("../../IPC/main", () => ({
    sendToMain: (id: string, value: any) => {
        mocks.sent.push({ id, value })
        // as the app does
        if (value?.changed && !mocks.isLocked) mocks.control({ action: "renew", id: value.id })
    }
}))
vi.mock("../../data/thumbnails", () => ({ getThumbnailFolderPath: () => mocks.cache }))
vi.mock("../OutputHelper", () => ({
    OutputHelper: {
        getOutput: (id: string) => mocks.outputs[id],
        getAllOutputs: () => Object.entries(mocks.outputs).map(([id, a]) => ({ ...a, id })),
        Visibility: { isShown: (id: string) => mocks.outputs[id].isOn },
        Lifecycle: { setPowerPointBehind: (id: string, state: string) => mocks.outputs[id]?.behind.push(state) },
        Values: { updateValue: ({ id, value }: any) => (mocks.outputs[id].onTop = value) }
    }
}))

import { OutputHelper } from "../OutputHelper"
import { checkPowerPoint, controlPowerPoint, readPowerPoint, startPowerPoint, TIMES } from "./powerPoint"

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "powerpoint-test-"))
mocks.cache = path.join(folder, "cache")
mocks.control = controlPowerPoint

function file(name: string) {
    const place = path.join(folder, name)
    fs.writeFileSync(place, "")
    return place
}

const laptop = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const projector = { id: 2, bounds: { x: 1920, y: 0, width: 1280, height: 720 } }

function addOutput(id: string, bounds: any, data: any = {}) {
    mocks.outputs[id] = { isOn: true, onTop: true, behind: [], window: { getBounds: () => bounds, isAlwaysOnTop: () => mocks.outputs[id].onTop }, ...data }
}

const states = () => mocks.sent.filter((a) => a.id === "PRESENTATION_STATE").map((a) => a.value)
const last = () => states().at(-1)
const alerts = () => mocks.sent.filter((a) => a.id === "ALERT").map((a) => a.value)
const press = (action: string, slide?: number) => controlPowerPoint({ action, slide })

beforeEach(() => {
    mocks.displays = [laptop, projector]
    mocks.outputs = {}
    addOutput("church", projector.bounds)
    mocks.sent = []
    mocks.focused = 0
    mocks.isLocked = false
    mocks.idle = 60
})
afterEach(() => press("stop"))
afterAll(() => {
    mocks.quit.forEach((run) => run())
    fs.rmSync(folder, { recursive: true, force: true })
})

describe("a PowerPoint that plays", () => {
    it("says that PowerPoint is installed", async () => {
        expect(await checkPowerPoint()).toEqual({ installed: true })
    })

    it("counts two quick presses as two steps", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        await Promise.all([press("next"), press("next")])
        expect(states().map((a) => a.stat.position)).toEqual([1, 2, 3])
        expect(last()).toMatchObject({ screen: true, windowName: "a.pptx", stat: { state: "running", slides: 8, click: 0, clicks: 2, atEnd: false } })
    })

    it("starts at a slide, also when Next is pressed before it is there", async () => {
        const started = startPowerPoint({ path: file("a.pptx"), slide: 4 })
        await Promise.all([started, press("next")])
        expect(last().stat.position).toBe(5)
    })

    it("starts again at the first slide", async () => {
        await startPowerPoint({ path: file("a.pptx"), slide: 3 })
        await press("next")
        await press("start_again")
        expect(last().stat).toMatchObject({ position: 1, click: 0 })
    })

    it("stays on the last slide", async () => {
        await startPowerPoint({ path: file("a.pptx"), slide: 8 })
        await press("next")
        expect(last().stat).toMatchObject({ state: "running", position: 8, atEnd: true })
    })

    it("gives the focus back to the app after each step", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        await press("next")
        expect(mocks.focused).toBe(2)
    })

    it("tells the state again while nobody presses, and that it was closed in PowerPoint", async () => {
        await startPowerPoint({ path: file("ends2.pptx") })
        await vi.waitFor(() => expect(states().length).toBeGreaterThan(1), 3000)
        expect(last().stat.state).toBe("running")

        await vi.waitFor(() => expect(last().stat.state).toBe("closed"), 5000)
        expect(mocks.outputs.church.onTop).toBe(true)
        expect(alerts()).toEqual([])
    }, 10000)

    it("is replaced by a second file", async () => {
        const [a, b] = [file("a.pptx"), file("b.pptx")]
        await startPowerPoint({ path: a })
        const late = press("next")
        await startPowerPoint({ path: b })
        await late
        expect(last()).toMatchObject({ id: b, stat: { position: 1 } })

        // for the one that is not there any more
        await controlPowerPoint({ action: "stop", id: a })
        await press("next")
        expect(last()).toMatchObject({ id: b, stat: { position: 2 } })
    })

    it("says nothing more after it was stopped, also when it was still starting", async () => {
        const starting = startPowerPoint({ path: file("a.pptx") })
        press("stop")
        await starting
        await press("next")
        expect(states()).toEqual([])
        expect(mocks.outputs.church.onTop).toBe(true)
    })

    it("says that the file is missing, and leaves the one on the screen alone", async () => {
        const a = file("a.pptx")
        await startPowerPoint({ path: a })
        await startPowerPoint({ path: path.join(folder, "gone.pptx") })
        expect(last()).toMatchObject({ error: "missing", stat: { state: "closed" } })
        expect(alerts()).toEqual(["presentation_control.missing"])

        await press("next")
        expect(last()).toMatchObject({ id: a, stat: { position: 2 } })
    })

    it("says when it cannot be opened", async () => {
        await startPowerPoint({ path: file("broken.pptx") })
        expect(last()).toMatchObject({ error: "failed", stat: { state: "closed" } })
        expect(alerts()).toEqual(["presentation_control.failed"])
        expect(mocks.outputs.church.onTop).toBe(true)
    })

    it("ends when the app closes, and can start after it", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        expect(mocks.quit).toHaveLength(1)
        mocks.quit[0]()
        expect(last().stat.state).toBe("closed")
        expect(mocks.quit).toHaveLength(0)

        await startPowerPoint({ path: file("a.pptx") })
        expect(last().stat.state).toBe("running")
    })
})

describe("the church's screen", () => {
    const church = () => mocks.outputs.church

    it("has PowerPoint behind the output, seen when it has started and covered before it ends", async () => {
        const starting = startPowerPoint({ path: file("a.pptx") })
        await vi.waitFor(() => expect(church().behind).toEqual(["covered"]))
        await starting
        expect(church()).toMatchObject({ onTop: true, behind: ["covered", "visible"] })

        await press("stop")
        expect(church()).toMatchObject({ onTop: true, behind: ["covered", "visible", ""] })
    })

    it("is covered while a second file takes the place of the first", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        await startPowerPoint({ path: file("b.pptx") })
        expect(church().behind).toEqual(["covered", "visible", "covered", "visible"])
        expect(last()).toMatchObject({ stat: { state: "running", position: 1 } })
    })

    it("plays a file that is started right after the last one was stopped", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        press("stop")
        await startPowerPoint({ path: file("b.pptx") })
        await new Promise((resolve) => setTimeout(resolve, 300))
        await press("next")
        expect(last()).toMatchObject({ windowName: "b.pptx", stat: { state: "running", position: 2 } })
    })

    it("is never seen through when it cannot be opened", async () => {
        await startPowerPoint({ path: file("broken.pptx") })
        expect(church().behind).toEqual(["covered", ""])
    })

    it("has an output that is not always on top above PowerPoint, only while it plays", async () => {
        church().onTop = false
        await startPowerPoint({ path: file("a.pptx") })
        await startPowerPoint({ path: file("b.pptx") })
        expect(church().onTop).toBe(true)
        await press("stop")
        expect(church().onTop).toBe(false)
    })

    it("has only an output of the stage below PowerPoint, when it is on the same monitor", async () => {
        const third = { id: 3, bounds: { x: -1280, y: 0, width: 1280, height: 720 } }
        mocks.displays = [third, laptop, projector]
        mocks.outputs = {}
        addOutput("singers", third.bounds, { isStage: true })
        addOutput("church", projector.bounds)
        addOutput("notes", projector.bounds, { isStage: true })

        const { singers, notes } = mocks.outputs
        await startPowerPoint({ path: file("a.pptx") })
        expect([church().onTop, singers.onTop, notes.onTop]).toEqual([true, true, false])
        expect([singers.behind, notes.behind]).toEqual([[], []])
        await press("stop")
        expect(notes.onTop).toBe(true)
    })

    it("has an output of the stage that is turned on later below PowerPoint", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        addOutput("notes", projector.bounds, { isStage: true })
        const changed = () => (OutputHelper.Visibility as any).shownChanged()
        changed()
        await vi.waitFor(() => expect(mocks.outputs.notes.onTop).toBe(false))
        expect(church().onTop).toBe(true)

        mocks.outputs.notes.isOn = false
        changed()
        await vi.waitFor(() => expect(mocks.outputs.notes.onTop).toBe(true))
    })

    it("is not used with one monitor", async () => {
        mocks.displays = [laptop]
        await startPowerPoint({ path: file("a.pptx") })
        expect(last().screen).toBe(false)
        expect(church()).toMatchObject({ onTop: true, behind: [] })
    })

    it("is not used when the output is off", async () => {
        mocks.outputs.church.isOn = false
        await startPowerPoint({ path: file("a.pptx") })
        expect(last().screen).toBe(false)
    })
})

describe("a PowerPoint while something else happens", () => {
    it("does not wait for another file that is read", async () => {
        await startPowerPoint({ path: file("a.pptx") })
        let isRead = false
        const read = readPowerPoint({ path: file("many-slow.pptx") }).then(() => (isRead = true))
        await new Promise((resolve) => setTimeout(resolve, 100))
        await press("next")
        expect(last().stat.position).toBe(2)
        expect(isRead).toBe(false)
        mocks.quit[0]()
        await read
    }, 20000)

    it("goes to the window behind the app when the output is turned off, at the same effect, and back", async () => {
        await startPowerPoint({ path: file("a.pptx"), slide: 3 })
        await press("next")
        const changed = () => (OutputHelper.Visibility as any).shownChanged()

        mocks.outputs.church.isOn = false
        changed()
        await vi.waitFor(() => expect(last()).toMatchObject({ screen: false, stat: { position: 3, click: 1 } }), 3000)
        expect(mocks.outputs.church.behind.at(-1)).toBe("")

        mocks.outputs.church.isOn = true
        changed()
        await vi.waitFor(() => expect(last()).toMatchObject({ screen: true, stat: { position: 3, click: 1 } }), 3000)
        expect(mocks.outputs.church.behind.at(-1)).toBe("visible")

        const told = states().length
        changed()
        await new Promise((resolve) => setTimeout(resolve, 100))
        expect(states()).toHaveLength(told)
    })
})

describe("a file that is changed while it plays", () => {
    const times = { ...TIMES }
    beforeAll(() => void Object.assign(TIMES, { state: 100, quiet: 300 }))
    afterAll(() => void Object.assign(TIMES, times))

    const change = (place: string, text: string) => fs.writeFileSync(place, text)
    /** the pictures and titles the app was told last */
    const list = () =>
        states()
            .filter((a) => a.slides)
            .at(-1)?.slides as any[] | undefined
    const titles = () => list()?.map((a) => a.title)
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    const soon = (check: () => void) => vi.waitFor(check, { timeout: 4000, interval: 50 })
    /** another name of its window: another show */
    const isRenewed = (times = 1) => expect(last().windowName).toMatch(new RegExp(`^${times}?\\d*-`))

    it("goes over to the new one at the same slide and effect, and tells what is new", async () => {
        const a = file("saved.pptx")
        await readPowerPoint({ path: a })
        await startPowerPoint({ path: a, slide: 3 })
        await press("next")
        change(a, "3: New words\n-1")
        await soon(() => expect(titles()?.[1]).toBe("New words"))
        expect(last().stat).toMatchObject({ position: 2, slides: 7, click: 1 })
        isRenewed()

        await press("next")
        await press("next")
        expect(last().stat).toMatchObject({ position: 3, click: 0 })
        // the others are the same as before
        expect(list()!.every((slide) => fs.existsSync(slide.picture))).toBe(true)
    })

    it("goes to the nearest slide before it when that one is gone", async () => {
        const a = file("gone-slide.pptx")
        await readPowerPoint({ path: a })
        await startPowerPoint({ path: a, slide: 5 })
        change(a, "-4\n-5")
        await soon(() => isRenewed())
        await soon(() => expect(titles()).toHaveLength(6))
        expect(last().stat).toMatchObject({ position: 3, slides: 6 })
    })

    it("waits for a file that is still being written, and goes on with the old one", async () => {
        const a = file("written.pptx")
        await startPowerPoint({ path: a, slide: 2 })
        change(a, "half")
        await wait(800)
        await press("next")
        expect(last()).toMatchObject({ windowName: "written.pptx", stat: { position: 3, slides: 8 } })
        expect(alerts()).toEqual([])

        change(a, "3: All of it")
        await soon(() => expect(titles()?.[2]).toBe("All of it"))
        expect(last().stat.position).toBe(3)
    })

    it("takes two quick changes at once", async () => {
        const a = file("twice.pptx")
        await startPowerPoint({ path: a })
        change(a, "1: One")
        await wait(30)
        change(a, "1: Two")
        await soon(() => expect(titles()?.[0]).toBe("Two"))
        await wait(600)
        const names = new Set(states().map((state) => state.windowName))
        expect(names.size).toBe(2)
    })

    it("does not lose a press that comes meanwhile", async () => {
        const a = file("pressed.pptx")
        await startPowerPoint({ path: a })
        mocks.isLocked = true
        change(a, "1: New")
        await soon(() => expect(last().changed).toBe(true))
        await Promise.all([press("next"), controlPowerPoint({ action: "renew", id: a }), press("next")])
        await soon(() => isRenewed())
        expect(last().stat.position).toBe(3)
    })

    it("waits while the outputs are locked, and while somebody types", async () => {
        const a = file("locked.pptx")
        await startPowerPoint({ path: a })
        mocks.isLocked = true
        change(a, "1: New")
        await soon(() => expect(last().changed).toBe(true))
        await wait(500)
        expect(last().windowName).toBe("locked.pptx")

        mocks.idle = 0
        mocks.isLocked = false
        await wait(500)
        expect(last().windowName).toBe("locked.pptx")
        mocks.idle = 1
        await soon(() => isRenewed())
        expect(last().changed).toBeUndefined()
    })

    it("does nothing when another file is changed, or its own was only looked at", async () => {
        const [a, b] = [file("mine.pptx"), file("other.pptx")]
        await startPowerPoint({ path: a })
        change(b, "1: New")
        await controlPowerPoint({ action: "renew", id: b })
        await controlPowerPoint({ action: "renew", id: a })
        fs.readFileSync(a)
        await wait(600)
        expect(states().some((state) => state.changed || state.slides || state.windowName !== "mine.pptx")).toBe(false)
    })

    it("stays stopped when it was stopped during the change", async () => {
        const a = file("stopped.pptx")
        await startPowerPoint({ path: a })
        mocks.isLocked = true
        change(a, "1: New")
        await soon(() => expect(last().changed).toBe(true))
        const renewing = controlPowerPoint({ action: "renew", id: a })
        press("stop")
        await renewing
        const told = states().length
        await wait(500)
        expect(states()).toHaveLength(told)
        expect(mocks.outputs.church.behind.at(-1)).toBe("")
    })

    it("plays what the user has open, tells each change, and goes back to the file when it is closed", async () => {
        const a = file("open.pptx")
        await readPowerPoint({ path: a })
        await startPowerPoint({ path: a, slide: 2 })
        change(`${a}.open`, "")
        await soon(() => expect(last().windowName).toBe("open.pptx"))
        await wait(600)

        change(`${a}.open`, "2: Typed\n7: Also")
        await soon(() => expect(titles()?.[1]).toBe("Typed"))
        // it is not seen now, so it comes later
        await soon(() => expect(titles()?.[6]).toBe("Also"))
        const picture = list()![1].picture
        change(`${a}.open`, "2: Typed more\n-1")
        await soon(() => expect(titles()?.[0]).toBe("Typed more"))
        expect(last().stat).toMatchObject({ position: 1, slides: 7 })
        expect(list()![0].picture).not.toBe(picture)

        // closed without saving, and a press comes before anybody has seen it
        fs.rmSync(`${a}.open`)
        await press("next")
        await soon(() => expect(last().stat).toMatchObject({ state: "running", slides: 8 }))
        await soon(() => expect(titles()?.slice(0, 2)).toEqual(["Walking by faith", "Where are you waiting?"]))
        expect(states().some((state) => state.stat.state === "closed")).toBe(false)
    })

    it("does not keep what is not saved for the file", async () => {
        const a = file("unsaved.pptx")
        change(`${a}.open`, "1: Not saved")
        expect((await readPowerPoint({ path: a })).slides![0].title).toBe("Not saved")
        fs.rmSync(`${a}.open`)
        expect((await readPowerPoint({ path: a })).slides![0].title).toBe("Walking by faith")
    })
})

describe("the slides of a file", () => {
    const pictureFolder = (read: any) => path.dirname(read.slides[0].picture)

    it("are read once, and again when the file was changed", async () => {
        const a = file("read.pptx")
        const [first, same] = await Promise.all([readPowerPoint({ path: a }), readPowerPoint({ path: a })])
        expect(first.slides).toHaveLength(8)
        expect(first.slides![2]).toMatchObject({ title: "What faith looks like", hidden: false })
        expect(same).toEqual(first)

        const list = path.join(pictureFolder(first), "slides.json")
        const readAt = fs.statSync(list).mtimeMs
        expect(await readPowerPoint({ path: a })).toEqual(first)
        expect(fs.statSync(list).mtimeMs).toBe(readAt)

        fs.writeFileSync(a, "changed")
        const changed = await readPowerPoint({ path: a })
        expect(pictureFolder(changed)).not.toBe(pictureFolder(first))
        expect(fs.existsSync(pictureFolder(first))).toBe(false)
    })

    it("are read again when a picture is gone", async () => {
        const a = file("pictures.pptx")
        const first = await readPowerPoint({ path: a })
        fs.rmSync(first.slides![4].picture)
        await readPowerPoint({ path: a })
        expect(fs.existsSync(first.slides![4].picture)).toBe(true)
    })

    it("keep the old pictures while the file is on the screen", async () => {
        const a = file("playing.pptx")
        const first = await readPowerPoint({ path: a })
        await startPowerPoint({ path: a })
        fs.writeFileSync(a, "changed")
        await readPowerPoint({ path: a })
        expect(fs.existsSync(first.slides![0].picture)).toBe(true)
    })

    it("are missing with the file, and fail when it cannot be opened", async () => {
        expect(await readPowerPoint({ path: path.join(folder, "gone.pptx") })).toEqual({ error: "missing" })
        expect(await readPowerPoint({ path: folder })).toEqual({ error: "failed" })
        expect(await readPowerPoint({ path: file("broken.pptx") })).toEqual({ error: "failed" })
    })
})
