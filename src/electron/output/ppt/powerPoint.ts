// Plays a PowerPoint on Windows, through public/assets/bin/powerpoint-connector.js. How and why: docs/POWERPOINT.md

import { execFile, spawn } from "child_process"
import { createHash } from "crypto"
import { app, screen, type Display } from "electron"
import fs from "fs"
import path from "path"
import { promisify } from "util"
import { getMainWindow, isWindows } from "../.."
import { ToMain } from "../../../types/IPC/ToMain"
import { getThumbnailFolderPath } from "../../data/thumbnails"
import { sendToMain } from "../../IPC/main"
import { liesOn } from "../helpers/churchDisplay"
import { OutputHelper } from "../OutputHelper"
import { CLOSED, CommandQueue, findMonitorName, getShowDisplay, readError, readSlides, readState, type Answer, type Command, type PowerPointError, type PowerPointSlides, type PowerPointStat } from "./powerPointState"

// made-up slides, so that the screens can be looked at without Windows: config/testing/powerpoint-stand-in.mjs
const isStandIn = !app.isPackaged && process.env.CJCRSG_POWERPOINT === "stand-in"
export const drivesPowerPoint = isWindows || isStandIn

const STATE_EVERY = 1000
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

export async function readPowerPoint(data: { path: string }): Promise<PowerPointSlides> {
    if (!drivesPowerPoint) return { error: "failed" }

    const stats = await getFile(data.path)
    if ("error" in stats) return stats

    const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16)
    // two parts, to find the pictures of the same file before it was changed
    const file = hash(data.path)
    const name = `${file}-${hash(`${stats.size} ${stats.mtimeMs}`)}`

    let read = reading.get(name)
    if (!read) {
        read = readInto(data.path, path.join(getThumbnailFolderPath(), "powerpoint"), name, file).finally(() => reading.delete(name))
        reading.set(name, read)
    }
    return read
}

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
        if (slides.slides.every((a) => fs.existsSync(a.picture))) return slides
    } catch {
        // not read before
    }

    try {
        await fs.promises.mkdir(folder, { recursive: true })
        // in parts: a press goes before the next one
        let answer: Answer
        const parts: any[] = []
        do {
            answer = await connector().send({ command: "READ", path: filePath, folder, from: parts.length + 1 }, READ_TIME)
            if (Array.isArray(answer.slides)) parts.push(...answer.slides)
        } while (!answer.error && answer.more === true && answer.slides?.length)
        const result = readSlides(answer.error ? answer : { ...answer, slides: parts })
        if (result.error) {
            console.error("Could not read the PowerPoint:", answer.error, answer.message)
            await fs.promises.rm(folder, { recursive: true, force: true })
            return result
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

type Show = { id: string; screen: boolean; monitor: string; position: number; click: number; windowName: string; hasStarted: boolean; sent: Promise<void> }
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
    const show: Show = { id: data.path, screen: false, monitor: "", position: data.slide || 1, click: data.click || 0, windowName: "", hasStarted: false, sent: new Promise((resolve) => (isSent = resolve)) }
    playing = show

    const { way, outputs } = await chooseWay()
    if (show !== playing) return isSent()
    show.screen = way.mode === "screen"
    show.monitor = way.mode === "screen" ? way.monitor : ""
    // the show before ends first when this one starts
    placeOutputs(outputs)
    await covered
    if (show !== playing) return isSent()

    // both at once, so a press meanwhile comes after them
    const starting = move({ command: "START", path: data.path, ...way })
    const going = show.position > 1 || show.click ? move({ command: "GOTO", slide: show.position, click: show.click }) : null
    isSent()

    const started = await starting
    if (show !== playing) return
    if (!readState(started) || started.error) {
        console.error("Could not start the PowerPoint:", started.error, started.message)
        return ended(show, readError(started))
    }

    const stat = (going && readState(await going)) || readState(started)
    if (show !== playing) return
    // before the app hears of it, so the output shows PowerPoint as soon as it has the slide
    uncover()
    received(show, stat, started)
    lookAgain(show)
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
    if (!(data.action in STEPS)) return console.error("MISSING PRESENTATION CONTROL")

    await asked?.file
    const show = playing
    if (!show) return
    await show.sent
    if (show !== playing) return

    const answer = await move(STEPS[data.action](data))
    received(show, readState(answer), answer)
}

function stopPowerPoint(id?: string) {
    if (!id || asked?.id === id) asked = null
    if (!playing || (id && playing.id !== id)) return
    finish()
}

/** PowerPoint comes to the front with each step. What the user types must never land in it. */
async function move(command: Command): Promise<Answer> {
    const answer = await connector().send(command)
    const window = getMainWindow()
    if (window && !window.isMinimized()) window.focus()
    return answer
}

function received(show: Show, stat: PowerPointStat | null, answer: Answer) {
    // a late answer of a show that was stopped, or replaced
    if (show !== playing || !stat) return
    if (stat.state === "closed") return ended(show)

    show.hasStarted = true
    show.position = stat.position
    show.click = stat.click || 0
    if (typeof answer.name === "string") show.windowName = answer.name
    sendToMain(ToMain.PRESENTATION_STATE, { id: show.id, stat, screen: show.screen, windowName: show.windowName })
}

/** a click in PowerPoint itself is seen too, and a show that was closed there */
function lookAgain(show: Show) {
    if (show !== playing) return
    if (nextLook) clearTimeout(nextLook)

    nextLook = setTimeout(async () => {
        // it goes before the parts of a file that is being read
        if (queue) {
            const answer = await queue.send({ command: "STATE" })
            received(show, readState(answer), answer)
        }
        lookAgain(show)
    }, STATE_EVERY)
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
    playing = null
    if (nextLook) clearTimeout(nextLook)

    // first, as PowerPoint leaves an empty window for some seconds
    placeOutputs([])
    queue?.dropSteps()
    covered.then(() => {
        // also after it was closed in PowerPoint: this closes the file, and PowerPoint when nobody else uses it.
        // One that starts meanwhile ends the show before it by itself.
        if (!playing) queue?.send({ command: "STOP" })
    })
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
    const file = await getFile(show.id)
    // another one that was asked for chooses its own way
    if (show !== playing || asked) return

    if ((way.mode === "screen" ? way.monitor : "") === show.monitor) {
        const above = outputs.filter((a) => !a.isStage)
        if (above.length === behind.length && above.every((a) => behind.includes(a.id))) return
        placeOutputs(outputs)
        return uncover()
    }

    // a show cannot change its window: it starts again where it was
    if ("error" in file) return ended(show, file.error)
    await startPowerPoint({ path: show.id, slide: show.position, click: show.click })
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
