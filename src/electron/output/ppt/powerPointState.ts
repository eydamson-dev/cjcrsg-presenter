// What PowerPoint is doing, and what can be done with it. How it is driven: docs/POWERPOINT.md
// No Electron calls in here, so it can be tested without PowerPoint and without monitors.

import { getAppDisplay, liesOn, type Monitor } from "../helpers/churchDisplay"

type Bounds = Monitor["bounds"]

export type PowerPointStat = {
    /** "closed": the show has ended, or it did not start. On a Mac there are other words for a show that runs. */
    state: string
    /** the slide on the screen, 1 is the first */
    position: number
    slides: number
    /** presses done on this slide, and how many it has. Not known on a Mac. */
    click?: number
    clicks?: number
    /** the last press of the last slide that is not hidden was done, and the show does not start over by itself */
    atEnd?: boolean
}

export type PowerPointError = "missing" | "failed"

export type PowerPointState = {
    /** path of the file */
    id: string
    stat: PowerPointStat
    /** PowerPoint is full screen on the church's monitor. If not, its window is behind the app, and the outputs show a picture of it. */
    screen?: boolean
    /** in the title of the window to take the picture of. It is not always the name of the file. */
    windowName?: string
    /** why it did not start */
    error?: PowerPointError
    /** only on a Mac */
    info?: any
}

export type PowerPointSlide = { picture: string; title: string; notes: string; hidden: boolean }
export type PowerPointSlides = { slides: PowerPointSlide[]; error?: undefined } | { slides?: undefined; error: PowerPointError }

// ---- Next and Back ----

/** false when there is nothing after this: one press more would be the black "End of slide show" page */
export function canGoNext(stat: PowerPointStat | null | undefined) {
    if (!stat?.slides || stat.state === "closed") return false
    if (stat.atEnd !== undefined) return !stat.atEnd
    return stat.position < stat.slides || effectsLeft(stat) > 0
}

export function canGoBack(stat: PowerPointStat | null | undefined) {
    if (!stat?.slides || stat.state === "closed") return false
    return stat.position > 1 || (stat.click || 0) > 0
}

/** the presses that are left on this slide */
export function effectsLeft(stat: PowerPointStat | null | undefined) {
    return Math.max(0, (stat?.clicks || 0) - (stat?.click || 0))
}

// ---- the way it is shown ----

export type OutputPlace = { bounds: Bounds; isOn: boolean; isStage: boolean }

/** the monitor for PowerPoint, null when there is none that the app is not on: then it plays in a window behind the app */
export function getShowDisplay<T extends Monitor>(displays: T[], appBounds: Bounds | null, outputs: OutputPlace[]): T | null {
    const appDisplay = getAppDisplay(displays, appBounds)
    if (!appDisplay) return null

    for (const output of outputs) {
        // the monitor of the singers is not the one of the church
        if (!output.isOn || output.isStage) continue

        const display = displays.find((a) => liesOn(output.bounds, a.bounds))
        // a mirrored monitor can be listed at the same place as the app's
        if (display && display !== appDisplay && !liesOn(display.bounds, appDisplay.bounds)) return display
    }

    return null
}

/** The name Windows has for the monitor at this place, from lines like `\\.\DISPLAY2 {X=1920,Y=0,Width=1280,Height=800}` */
export function findMonitorName(list: string, place: Bounds) {
    // a scaled monitor can be a point off, as Electron rounds
    const isNear = (a: number, b: number) => Math.abs(a - b) <= 2

    for (const line of list.split("\n")) {
        const found = /^\s*(\S+)\s+\{X=(-?\d+),\s*Y=(-?\d+),\s*Width=(\d+),\s*Height=(\d+)\}/.exec(line)
        if (!found) continue
        const [x, y, width, height] = found.slice(2).map(Number)
        if (isNear(x, place.x) && isNear(y, place.y) && isNear(width, place.width) && isNear(height, place.height)) return found[1]
    }
    return ""
}

// ---- the answers of the connector ----

export type Answer = { [key: string]: any; error?: string }
export type Command = { command: string; [key: string]: any }

const isNumber = (value: any): value is number => typeof value === "number" && Number.isFinite(value)

export const CLOSED: PowerPointStat = { state: "closed", position: 0, slides: 0, click: 0, clicks: 0, atEnd: true }

/** null when the answer says nothing about the show, as when PowerPoint was busy: what was known before is still the best */
export function readState(answer: Answer | null | undefined): PowerPointStat | null {
    if (!answer) return null
    if (answer.error) return answer.error === "not-running" || answer.error === "no-powerpoint" ? { ...CLOSED } : null
    if (answer.running === false) return { ...CLOSED }

    const { position, slides, click, clicks, atEnd } = answer
    if (answer.running !== true || !isNumber(position) || !isNumber(slides)) return null
    return { state: "running", position, slides, click: isNumber(click) ? click : 0, clicks: isNumber(clicks) ? clicks : 0, atEnd: atEnd === true }
}

export function readSlides(answer: Answer | null | undefined): PowerPointSlides {
    if (answer?.error) return { error: readError(answer) }
    if (!Array.isArray(answer?.slides) || answer!.slides.some((a: any) => typeof a?.image !== "string")) return { error: "failed" }

    return { slides: answer!.slides.map((a: any) => ({ picture: a.image, title: String(a.title || ""), notes: String(a.notes || ""), hidden: a.hidden === true })) }
}

export function readError(answer: Answer): PowerPointError {
    return answer.error === "no-file" ? "missing" : "failed"
}

/** The connector only understands ASCII */
export function toLine(data: Command) {
    return JSON.stringify(data).replace(/[\u007f-\uffff]/g, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0")) + "\n"
}

type Waiting = { data: Command; time: number; done: (answer: Answer) => void }

const LATE = 60 * 1000

/**
 * One command at a time, so no press is lost and an answer always belongs to the command before it.
 * A command always gets an answer: with `error` when the connector gave none.
 */
export class CommandQueue {
    private waiting: Waiting[] = []
    private current: Waiting | null = null
    private timer: NodeJS.Timeout | null = null
    private received = ""
    private isClosed = false

    /** `gaveUp`: an answer did not come. The order is lost then, so this queue cannot be used any more. */
    constructor(
        private write: (line: string) => void,
        private gaveUp: () => void
    ) {}

    get isIdle() {
        return !this.current
    }

    /** a slow READ can wait: it never goes before a press that came later */
    send(data: Command, time = LATE): Promise<Answer> {
        return new Promise((done) => {
            if (this.isClosed) return done({ error: "closed" })

            const firstRead = data.command === "READ" ? -1 : this.waiting.findIndex((a) => a.data.command === "READ")
            this.waiting.splice(firstRead < 0 ? this.waiting.length : firstRead, 0, { data, time, done })
            this.sendNext()
        })
    }

    /** what was asked of a show that will not be there any more */
    dropSteps() {
        const isRead = (a: Waiting) => a.data.command === "READ" || a.data.command === "CHECK"
        const dropped = this.waiting.filter((a) => !isRead(a))
        this.waiting = this.waiting.filter(isRead)
        dropped.forEach((a) => a.done({ error: "dropped" }))
    }

    receive(text: string) {
        const lines = (this.received + text).split("\n")
        this.received = lines.pop() || ""

        lines.forEach((line) => {
            // each answer is an object. Anything else is a message of Windows, and the answer still comes.
            if (!this.current || !line.trim().startsWith("{")) return
            this.answer(parse(line))
        })
    }

    close() {
        this.isClosed = true
        const left = [...(this.current ? [this.current] : []), ...this.waiting]
        this.current = null
        this.waiting = []
        if (this.timer) clearTimeout(this.timer)
        left.forEach((a) => a.done({ error: "closed" }))
    }

    private sendNext() {
        if (this.current || !this.waiting.length) return

        this.current = this.waiting.shift()!
        this.timer = setTimeout(() => {
            this.close()
            this.gaveUp()
        }, this.current.time)
        this.write(toLine(this.current.data))
    }

    private answer(answer: Answer) {
        const { done } = this.current!
        this.current = null
        if (this.timer) clearTimeout(this.timer)
        done(answer)
        this.sendNext()
    }
}

function parse(line: string): Answer {
    try {
        return JSON.parse(line)
    } catch {
        return { error: "broken" }
    }
}
