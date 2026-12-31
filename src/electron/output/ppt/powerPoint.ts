// Plays a PowerPoint on Windows, through public/assets/bin/powerpoint-connector.js. How and why: docs/POWERPOINT.md

import { execFile, spawn } from "child_process"
import { createHash } from "crypto"
import { app, powerMonitor, screen, type Display } from "electron"
import fs from "fs"
import path from "path"
import { promisify } from "util"
import { getMainWindow, isWindows } from "../.."
import { ToMain } from "../../../types/IPC/ToMain"
import { getThumbnailFolderPath } from "../../data/thumbnails"
import { sendToMain } from "../../IPC/main"
import { liesOn } from "../helpers/churchDisplay"
import { OutputHelper } from "../OutputHelper"
import { CLOSED, CommandQueue, FileWatch, findMonitorName, getSeenSlides, getShowDisplay, readError, readSlide, readSlides, readState, type Answer, type Command, type PowerPointError, type PowerPointSlide, type PowerPointSlides, type PowerPointStat } from "./powerPointState"

// made-up slides, so that the screens can be looked at without Windows: config/testing/powerpoint-stand-in.mjs
const isStandIn = !app.isPackaged && process.env.CJCRSG_POWERPOINT === "stand-in"
export const drivesPowerPoint = isWindows || isStandIn

// in one place, so the tests do not have to wait for them
export const TIMES = {
    state: 1000,
    // PowerPoint moves the user's own window when a transition ends: until then
    moving: 250,
    // after the last change, before all slides are read again
    quiet: 4000,
    // of each second, for the slides that are not seen now
    rest: 600,
    // a new version of the file takes the focus for a moment. Not while somebody types, but not later than this.
    typing: 10 * 1000
}
// an output needs a moment to cover PowerPoint, or the desktop is seen when the show ends
const COVER_TIME = 150
// a file with hundreds of slides
const READ_TIME = 10 * 60 * 1000

// ---- the connector ----

let queue: CommandQueue | null = null

function connector(): CommandQueue {
    if (queue) return queue

    const child = isStandIn ? spawn(process.execPath, [path.join(app.getAppPath(), "config", "testing", "powerpoint-stand-in.mjs")], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } }) : spawn("cscript.exe", ["//Nologo", "//E:JScript", getScriptPath()], { windowsHide: true })

    const lost = () => {
        app.off("will-quit", letGo)
        created.close()
        if (queue !== created) return
        queue = null
        if (playing) ended(playing, playing.hasStarted ? undefined : "failed")
    }
    // It ends the show itself when its input closes. Killed, it would leave PowerPoint on the church's screen.
    const letGo = () => {
        child.stdin.end()
        lost()
    }

    const created = new CommandQueue((line) => child.stdin.write(line), letGo)
    queue = created

    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (text: string) => created.receive(text))
    child.stderr.on("data", (text: Buffer) => console.warn("POWERPOINT:", text.toString().trim()))
    child.stdin.on("error", lost)
    child.on("error", (err) => {
        console.error("Could not start the PowerPoint connector:", err)
        lost()
    })
    child.on("exit", lost)
    app.once("will-quit", letGo)

    return created
}

function getScriptPath() {
    return path.join(app.getAppPath(), "public", "assets", "bin", "powerpoint-connector.js").replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`)
}

let isInstalled = false
export async function checkPowerPoint() {
    if (!drivesPowerPoint) return { installed: false }
    // kept, as the answer would have to wait for a file that is being read
    if (!isInstalled) isInstalled = (await connector().send({ command: "CHECK" })).installed === true
    return { installed: isInstalled }
}

// ---- the slides of a file ----

const reading = new Map<string, Promise<PowerPointSlides>>()
// what the app has of each file
const lastReads = new Map<string, Promise<PowerPointSlides>>()

export async function readPowerPoint(data: { path: string }): Promise<PowerPointSlides> {
    if (!drivesPowerPoint) return { error: "failed" }

    const stats = await getFile(data.path)
    if ("error" in stats) return stats

    // two parts, to find the pictures of the same file before it was changed
    const file = hash(data.path)
    const name = `${file}-${hash(getVersion(stats))}`

    let read = reading.get(name)
    if (!read) {
        read = readInto(data.path, path.join(getThumbnailFolderPath(), "powerpoint"), name, file).finally(() => reading.delete(name))
        reading.set(name, read)
    }
    lastReads.set(data.path, read)
    return read
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16)

/** empty for a file that is not there, or that has nothing in it yet */
const getVersion = (stats: fs.Stats | { error: PowerPointError }) => ("error" in stats ? "" : `${stats.size} ${stats.mtimeMs}`)

async function getFile(filePath: string): Promise<fs.Stats | { error: PowerPointError }> {
    try {
        const stats = await fs.promises.stat(filePath)
        return stats.isFile() ? stats : { error: "failed" }
    } catch (err) {
        return { error: ["ENOENT", "ENOTDIR"].includes((err as NodeJS.ErrnoException).code || "") ? "missing" : "failed" }
    }
}

async function readInto(filePath: string, parent: string, name: string, file: string): Promise<PowerPointSlides> {
    const folder = path.join(parent, name)
    // written last, so a folder without it was not finished
    const list = path.join(folder, "slides.json")

    try {
        const slides: PowerPointSlides = { slides: JSON.parse(await fs.promises.readFile(list, "utf8")) }
        if (slides.slides.every((a) => a.id !== undefined && fs.existsSync(a.picture))) return slides
    } catch {
        // not read before
    }

    try {
        await fs.promises.mkdir(folder, { recursive: true })
        // in parts: a press goes before the next one
        let answer: Answer
        const parts: any[] = []
        let isUnsaved = false
        do {
            answer = await connector().send({ command: "READ", path: filePath, folder, from: parts.length + 1 }, READ_TIME)
            if (Array.isArray(answer.slides)) parts.push(...answer.slides)
            if (answer.unsaved === true) isUnsaved = true
        } while (!answer.error && answer.more === true && answer.slides?.length)
        const result = readSlides(answer.error ? answer : { ...answer, slides: parts })
        if (result.error) {
            console.error("Could not read the PowerPoint:", answer.error, answer.message)
            await fs.promises.rm(folder, { recursive: true, force: true })
            return result
        }

        // the user has it open, with changes that are not in the file: not to be found again for the file
        if (isUnsaved) {
            const own = `${folder}-${Date.now()}`
            await fs.promises.rename(folder, own)
            return { slides: result.slides!.map((a) => ({ ...a, picture: path.join(own, path.basename(a.picture)) })) }
        }

        await fs.promises.writeFile(list, JSON.stringify(result.slides))
        // the pictures of a show that is running are still in use
        if (playing?.id !== filePath) await removeOlder(parent, name, file)
        return result
    } catch (err) {
        console.error("Could not read the PowerPoint:", err)
        return { error: "failed" }
    }
}

async function removeOlder(parent: string, name: string, file: string) {
    const older = (await fs.promises.readdir(parent)).filter((a) => a.startsWith(`${file}-`) && a !== name)
    await Promise.all(older.map((a) => fs.promises.rm(path.join(parent, a), { recursive: true, force: true }).catch(() => null)))
}

// ---- the show ----

type Show = { id: string; screen: boolean; monitor: string; way: Way | null; position: number; click: number; windowName: string; hasStarted: boolean; sent: Promise<void>; stat: PowerPointStat | null; file: FileWatch; isLooking?: boolean; changedSince: number; version: string; isTheirs?: boolean; slides: ShowSlides }
/** The slides as they are in the show now. `known` is null until what was read before is there. */
type ShowSlides = { known: Map<number, PowerPointSlide> | null; ids: number[]; isReading: boolean; wasSaved: boolean; changedAt: number; rest: number[]; round: number }
let playing: Show | null = null
// asked for, but the file is still looked up: that takes long on a network folder
let asked: { id: string; file: ReturnType<typeof getFile> } | null = null
let nextLook: NodeJS.Timeout | null = null

export async function startPowerPoint(data: { path: string; slide?: number; click?: number }) {
    OutputHelper.Visibility.shownChanged = followOutputs
    const mine = { id: data.path, file: getFile(data.path) }
    asked = mine
    const file = await mine.file
    if (asked !== mine) return
    asked = null

    // what is on the screen stays there
    if ("error" in file) return notStarted(data.path, file.error)

    if (nextLook) clearTimeout(nextLook)
    queue?.dropSteps()

    let isSent: () => void = () => null
    const show: Show = { id: data.path, screen: false, monitor: "", position: data.slide || 1, click: data.click || 0, windowName: "", hasStarted: false, sent: new Promise((resolve) => (isSent = resolve)), way: null, stat: null, file: new FileWatch(getVersion(file)), changedSince: 0, version: "", slides: { known: null, ids: [], isReading: false, wasSaved: true, changedAt: 0, rest: [], round: 0 } }
    playing = show

    const { way, outputs } = await chooseWay()
    if (show !== playing) return isSent()
    show.screen = way.mode === "screen"
    show.monitor = way.mode === "screen" ? way.monitor : ""
    show.way = way
    // the show before ends first when this one starts
    placeOutputs(outputs)
    await covered
    if (show !== playing) return isSent()

    const starting = move({ command: "START", path: data.path, ...way, slide: show.position, click: show.click })
    isSent()

    const started = await starting
    if (show !== playing) return
    if (!readState(started) || started.error) {
        console.error("Could not start the PowerPoint:", started.error, started.message)
        return ended(show, readError(started))
    }

    // before the app hears of it, so the output shows PowerPoint as soon as it has the slide
    uncover()
    received(show, started)
    lookAgain(show, started)
}

const STEPS: { [action: string]: (data: { slide?: number }) => Command } = {
    next: () => ({ command: "NEXT" }),
    previous: () => ({ command: "PREV" }),
    first: () => ({ command: "FIRST" }),
    start_again: () => ({ command: "FIRST" }),
    goto: ({ slide }) => ({ command: "GOTO", slide: slide || 1 })
}

export async function controlPowerPoint(data: { action: string; slide?: number; id?: string }) {
    if (data.action === "stop") return stopPowerPoint(data.id)
    if (data.action === "renew") return renew(data.id)
    if (!(data.action in STEPS)) return console.error("MISSING PRESENTATION CONTROL")

    await asked?.file
    const show = playing
    if (!show) return
    await show.sent
    if (show !== playing) return

    const answer = await move(STEPS[data.action](data))
    received(show, answer)
    if (answer.moving === true && show === playing) lookAgain(show, answer)
}

function stopPowerPoint(id?: string) {
    if (!id || asked?.id === id) asked = null
    if (!playing || (id && playing.id !== id)) return
    finish()
}

/** PowerPoint comes to the front with each step. What the user types must never land in it, but who works in PowerPoint goes on there. */
async function move(command: Command): Promise<Answer> {
    const answer = await connector().send(command)
    takeFocus(answer)
    return answer
}

function takeFocus(answer: Answer) {
    if (answer.typing === true || answer.error === "busy") return
    const window = getMainWindow()
    if (window && !window.isMinimized()) window.focus()
}

function received(show: Show, answer: Answer) {
    const stat = readState(answer)
    // a late answer of a show that was stopped, or replaced
    if (show !== playing || !stat) return
    if (stat.state === "closed") {
        closed(show, answer).catch((err) => console.error("Could not end or restart the PowerPoint:", err))
        return
    }

    show.hasStarted = true
    show.stat = stat
    if (typeof answer.theirs === "boolean") show.isTheirs = answer.theirs
    show.position = stat.position
    show.click = stat.click || 0
    if (typeof answer.name === "string") show.windowName = answer.name
    tell(show)
}

function tell(show: Show, slides?: PowerPointSlide[]) {
    if (!show.stat) return
    sendToMain(ToMain.PRESENTATION_STATE, { id: show.id, stat: show.stat, screen: show.screen, windowName: show.windowName, ...(show.changedSince && { changed: true }), ...(slides && { slides }) })
}

async function closed(show: Show, answer: Answer) {
    if (show.isTheirs) {
        // only this one tells why
        const isFileClosed = answer.closedFile ?? (await queue?.send({ command: "STATE" }))?.closedFile
        if (show !== playing) return
        if (isFileClosed === true) return startAgain(show)
    }
    ended(show)
}

/** in another window, or after the user closed the file: where it was */
async function startAgain(show: Show) {
    const file = await getFile(show.id)
    // another one that was asked for goes on
    if (show !== playing || asked) return
    if ("error" in file) return ended(show, file.error)
    await startPowerPoint({ path: show.id, slide: show.position, click: show.click })
    // the app has the slides of the show before, also what was not saved
    if (playing?.id === show.id && playing !== show) playing.slides = { ...show.slides, isReading: false, wasSaved: false, changedAt: Date.now() }
}

/** a click in PowerPoint itself is seen too, and a show that was closed there */
function lookAgain(show: Show, last?: Answer) {
    if (show !== playing) return
    if (nextLook) clearTimeout(nextLook)

    nextLook = setTimeout(
        async () => {
            // it goes before the parts of a file that is being read
            if (queue) {
                const answer = await queue.send({ command: "STATE" })
                // the connector left the user's file for the saved one, in a new show
                if (show === playing && show.isTheirs && answer.theirs === false) takeFocus(answer)
                received(show, answer)
                // they take their time, and the state is asked for meanwhile
                lookForNewFile(show, answer)
                readChanges(show, answer).catch((err) => console.error("Could not read the changes in the PowerPoint:", err))
                return lookAgain(show, answer)
            }
            lookAgain(show)
        },
        last?.moving === true ? TIMES.moving : TIMES.state
    )
}

// ---- a file that is changed while it plays ----

/** Saved on another computer, or opened by the user: then the show goes over to it. */
async function lookForNewFile(show: Show, answer: Answer) {
    if (show !== playing || show.isLooking || show.isTheirs || typeof answer.opened !== "boolean") return

    show.isLooking = true
    const file = await getFile(show.id)
    show.isLooking = false
    if (show !== playing || show.isTheirs) return

    const version = getVersion(file)
    // the user's own window is another version of it
    show.version = version && answer.opened ? `${version} open` : version
    const isChanged = show.file.isChanged(show.version)
    const isNew = isChanged !== !!show.changedSince
    if (!isNew) return
    show.changedSince = isChanged ? Date.now() : 0
    tell(show)
}

/** The app asks for it each second, as long as it waits and the outputs are not locked. */
async function renew(id?: string) {
    const show = playing
    if (!show?.way || show.id !== id || asked || !show.changedSince || show.isLooking || show.isTheirs) return
    if (powerMonitor.getSystemIdleTime() < 1 && Date.now() - show.changedSince < TIMES.typing) return

    // nothing else looks for the file meanwhile
    show.isLooking = true
    show.changedSince = 0
    const { version } = show
    // the app can have been moved
    const way = show.way.mode === "window" ? { ...show.way, bounds: getMainWindow()?.getBounds() } : show.way

    // the one that plays goes on until the new one is there, and also when that cannot be opened
    const answer = await move({ command: "START", path: show.id, ...way, renew: true })
    show.isLooking = false
    if (show !== playing) return
    if (!readState(answer) || answer.error) {
        console.warn("Could not go over to the new PowerPoint:", answer.error, answer.message)
        return show.file.couldNotShow(version)
    }

    show.file.shows(version)
    show.slides.changedAt = Date.now()
    show.slides.wasSaved = false
    received(show, answer)
}

/** One slide at a time, so a press never waits: first what is seen now, and the others when the changes have stopped. */
async function readChanges(show: Show, answer: Answer) {
    const { slides } = show
    // PowerPoint is slow during a transition
    if (show !== playing || !show.stat || slides.isReading || answer.running !== true || answer.moving === true) return

    const isSaved = answer.saved !== false
    // since the last time nothing can have been changed
    if (isSaved && slides.wasSaved && !slides.changedAt && !slides.rest.length) return

    slides.isReading = true
    try {
        if (!slides.known) {
            slides.known = await getKnown(show)
            slides.ids = [...slides.known.keys()]
            // what was read before can be the file without what is not saved
            if (!isSaved) slides.changedAt ||= 1
        }
        const { known } = slides
        const order = await connector().send({ command: "ORDER" })
        if (show !== playing || !Array.isArray(order.ids)) return

        const ids: number[] = order.ids
        let isChanged = ids.join() !== slides.ids.join()
        slides.ids = ids
        slides.rest = slides.rest.filter((id) => ids.includes(id))

        const read = async (id: number) => {
            const isNew = await readAgain(show, id)
            if (isNew) isChanged = true
        }

        const seen = getSeenSlides(ids, show.stat.position, (id) => !!known.get(id)?.hidden)
        // and the one that is open in the user's own window
        if (ids.includes(answer.edited)) seen.push(answer.edited)
        for (const id of new Set(seen)) await read(id)

        // nothing tells that something was changed on another slide, so each has its turn
        const missing = ids.filter((id) => !known.has(id))
        const others = missing.length ? missing : slides.rest.length ? slides.rest : ids.length ? [ids[slides.round++ % ids.length]] : []
        const until = Date.now() + TIMES.rest
        for (const id of [...others]) {
            if (show !== playing || Date.now() > until) break
            await read(id)
            slides.rest = slides.rest.filter((a) => a !== id)
        }
        if (show !== playing) return

        if (isChanged) {
            slides.changedAt = Date.now()
            // with those that are not read yet, or the numbers would be wrong
            tell(
                show,
                ids.map((id) => known.get(id) || { picture: "", title: "", notes: "", hidden: false, id })
            )
        } else if (slides.changedAt && Date.now() - slides.changedAt >= TIMES.quiet) {
            slides.changedAt = 0
            slides.rest = [...ids]
        }
        slides.wasSaved = isSaved
    } finally {
        slides.isReading = false
    }
}

const getOwnFolder = (show: Show) => path.join(getThumbnailFolderPath(), "powerpoint", `${hash(show.id)}-now`)

async function getKnown(show: Show) {
    // not read now, as that would be the new version, and the app would not hear what is new
    const before = await lastReads.get(show.id)
    const known = new Map((before?.slides || []).filter((a) => a.id !== undefined).map((a) => [a.id!, a]))

    // those of the show before
    await fs.promises.rm(getOwnFolder(show), { recursive: true, force: true })
    await fs.promises.mkdir(getOwnFolder(show), { recursive: true })
    return known
}

/** Returns if it is another one than before. A new picture has a new name, or the app would show the old one. */
async function readAgain(show: Show, id: number) {
    const image = path.join(getOwnFolder(show), `${id}-${Date.now()}.png`)
    const answer = await connector().send({ command: "SLIDE", id, image })
    if (show !== playing || typeof answer.slide?.image !== "string") return false

    const slide = readSlide(answer.slide)
    const before = show.slides.known!.get(id)
    if (before && (await isSameFile(before.picture, slide.picture))) {
        await fs.promises.rm(slide.picture, { force: true })
        slide.picture = before.picture
        if (before.title === slide.title && before.notes === slide.notes && before.hidden === slide.hidden) return false
    }
    show.slides.known!.set(id, slide)
    return true
}

async function isSameFile(a: string, b: string) {
    try {
        const [first, second] = await Promise.all([a, b].map((file) => fs.promises.readFile(file)))
        return first.equals(second)
    } catch {
        return false
    }
}

function ended(show: Show, error?: PowerPointError) {
    if (show !== playing) return
    finish()

    if (error) notStarted(show.id, error)
    else sendToMain(ToMain.PRESENTATION_STATE, { id: show.id, stat: { ...CLOSED }, screen: show.screen })
}

function notStarted(id: string, error: PowerPointError) {
    sendToMain(ToMain.PRESENTATION_STATE, { id, stat: { ...CLOSED }, screen: false, error })
    sendToMain(ToMain.ALERT, `presentation_control.${error}`)
}

function finish() {
    const wasTheirs = playing?.isTheirs
    playing = null
    if (nextLook) clearTimeout(nextLook)

    // first, as PowerPoint leaves an empty window for some seconds
    placeOutputs([])
    queue?.dropSteps()
    covered.then(() => closeShow(!!wasTheirs))
}

async function closeShow(wasTheirs: boolean) {
    // also after it was closed in PowerPoint: this closes the file, and PowerPoint when nobody else uses it.
    // One that starts meanwhile ends the show before it by itself.
    if (playing || !queue) return
    const command = { command: "STOP" }
    // the user's own window comes to the front when its show ends
    const answer = await (wasTheirs ? move(command) : queue.send(command))
    // PowerPoint did not take it: the show is still there
    if (answer.error === "busy") setTimeout(() => closeShow(wasTheirs), TIMES.state)
}

// ---- the way it is shown ----

let following: Promise<void> = Promise.resolve()
/** An output was turned on or off: PowerPoint must never be left on a monitor without it. */
function followOutputs() {
    following = following.then(follow).catch((err) => console.error("Could not move the PowerPoint:", err))
}

async function follow() {
    const show = playing
    if (!show) return
    await show.sent
    if (show !== playing) return

    const { way, outputs } = await chooseWay()
    // another one that was asked for chooses its own way
    if (show !== playing || asked) return

    if ((way.mode === "screen" ? way.monitor : "") === show.monitor) {
        const above = outputs.filter((a) => !a.isStage)
        const isSame = above.length === behind.length && above.every((a) => behind.includes(a.id))
        // also one for the stage that came to this monitor, or left it
        const isPlaced = outputs.every((a) => !!OutputHelper.getOutput(a.id)?.window.isAlwaysOnTop() !== a.isStage) && [...places.keys()].every((id) => outputs.some((a) => a.id === id))
        if (isSame && isPlaced) return
        placeOutputs(outputs)
        return uncover()
    }

    // a show cannot change its window: it starts again where it was
    await startAgain(show)
}

type Way = { mode: "screen"; monitor: string } | { mode: "window"; bounds?: Electron.Rectangle }

// Full screen on the church's monitor works, says docs/POWERPOINT.md. Without such a monitor it is in a window behind the app.
async function chooseWay(): Promise<{ way: Way; outputs: Place[] }> {
    const appBounds = getMainWindow()?.getBounds()
    const isShown = (id: string) => OutputHelper.Visibility.isShown(id)
    const outputs = OutputHelper.getAllOutputs()
        .filter((a) => isShown(a.id))
        .map((a) => ({ id: a.id, bounds: a.window.getBounds(), isOn: true, isStage: !!a.isStage }))

    const display = getShowDisplay(screen.getAllDisplays(), appBounds || null, outputs)
    // without its name PowerPoint would choose a monitor itself, and that can be the one of the app
    const monitor = display ? await getMonitorName(display) : ""
    if (!display || !monitor) return { way: { mode: "window", bounds: appBounds }, outputs: [] }

    return { way: { mode: "screen", monitor }, outputs: outputs.filter((a) => liesOn(a.bounds, display.bounds)) }
}

// The names of the monitors with their place. The first line is needed, or the places are wrong on a scaled monitor.
const LIST_MONITORS = `Add-Type 'using System;using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern bool SetProcessDpiAwarenessContext(IntPtr v);}'
[void][D]::SetProcessDpiAwarenessContext([IntPtr]-4); Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Screen]::AllScreens | % { "$($_.DeviceName) $($_.Bounds)" }`

let monitors = { key: "", list: "" }
async function getMonitorName(display: Display) {
    if (isStandIn) return "stand-in"

    try {
        const key = JSON.stringify(screen.getAllDisplays().map((a) => [a.id, a.bounds, a.scaleFactor]))
        // it takes about a second
        if (monitors.key !== key) {
            const script = Buffer.from(LIST_MONITORS, "utf16le").toString("base64")
            const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", script], { timeout: 15000, windowsHide: true })
            monitors = { key, list: stdout }
        }

        const name = findMonitorName(monitors.list, screen.dipToScreenRect(null, display.bounds))
        if (!name) monitors.key = ""
        return name
    } catch (err) {
        console.error("Could not get the names of the monitors:", err)
        return ""
    }
}

// ---- the outputs on the monitor of PowerPoint ----

type Place = { id: string; isStage: boolean }

// if each was always on top before
const places = new Map<string, boolean>()
let behind: string[] = []
let isUncovered = false
let covered: Promise<void> = Promise.resolve()

/** The church's output goes above PowerPoint, for the overlays. One for the stage would hide it. The others get back what they had. */
function placeOutputs(outputs: Place[]) {
    const setOnTop = (id: string, value: boolean) => OutputHelper.Values.updateValue({ id, key: "alwaysOnTop", value })

    if (isUncovered) covered = new Promise((resolve) => setTimeout(resolve, COVER_TIME))
    isUncovered = false
    const above = outputs.filter((a) => !a.isStage).map((a) => a.id)
    behind.filter((id) => !above.includes(id)).forEach((id) => OutputHelper.Lifecycle.setPowerPointBehind(id, ""))
    above.forEach((id) => OutputHelper.Lifecycle.setPowerPointBehind(id, "covered"))
    behind = above

    places.forEach((wasOnTop, id) => {
        if (outputs.some((a) => a.id === id)) return
        places.delete(id)
        setOnTop(id, wasOnTop)
    })
    outputs.forEach(({ id, isStage }) => {
        const isOnTop = !!OutputHelper.getOutput(id)?.window.isAlwaysOnTop()
        if (isOnTop !== isStage) return
        if (!places.has(id)) places.set(id, isOnTop)
        setOnTop(id, !isStage)
    })
}

function uncover() {
    isUncovered = behind.length > 0
    behind.forEach((id) => OutputHelper.Lifecycle.setPowerPointBehind(id, "visible"))
}
