import type { Item, Timer } from "../../../types/Show"
import { parseShadowValue } from "../edit/scripts/edit"
import { getStyles } from "../helpers/style"

// What the tools of a timer read and change. The timer itself is shared by slides, how it looks is in the item.

export const QUICK_MINUTES = [1, 3, 5, 10, 15, 30]
export const WARN_TIMES = [10, 30, 60]
const NEW_SECONDS = 300
const MAX_SECONDS = 60 * 60 * 24 * 30

/** "7" is 7 minutes, "7:30" and "1:05:00" are as written. Null for anything else. */
export function parseTime(text: string): number | null {
    const parts = text.trim().split(":")
    if (parts.length > 3 || !parts.every((part) => /^\d+$/.test(part.trim()))) return null

    const numbers = parts.map(Number)
    if (numbers.slice(1).some((number) => number > 59)) return null

    const seconds = numbers.length === 1 ? numbers[0] * 60 : numbers.reduce((total, number) => total * 60 + number, 0)
    return Math.min(MAX_SECONDS, seconds)
}

export function formatTime(seconds: number) {
    const two = (number: number) => String(number).padStart(2, "0")
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const end = two(Math.floor(seconds % 60))
    return hours ? `${hours}:${two(minutes)}:${end}` : `${minutes}:${end}`
}

export const getStart = (timer: Timer) => Number(timer.start ?? NEW_SECONDS)

/** "pco", "up" and "variable" are only changed in the window of the timer. */
export type TimerKind = "minutes" | "time" | "event" | "pco" | "up" | "variable"
export function getKind(timer: Timer): TimerKind {
    if (timer.type === "pco_live") return "pco"
    if (timer.type === "clock") return "time"
    if (timer.type === "event") return "event"
    if (timer.startDynamic || timer.endDynamic) return "variable"
    return Number(timer.end || 0) > getStart(timer) ? "up" : "minutes"
}

/** The minutes are kept, for when it is changed back. */
export function changeKind(timer: Timer, kind: "minutes" | "time" | "event", firstEvent = ""): Timer {
    if (kind === "time") return { ...timer, type: "clock", time: timer.time || "12:00" }
    if (kind === "event") return { ...timer, type: "event", event: timer.event || firstEvent }
    return { ...timer, type: "counter", start: getStart(timer), end: timer.end || 0 }
}

export function setSeconds(timer: Timer, seconds: number): Timer {
    const start = Math.min(MAX_SECONDS, Math.max(0, seconds))
    // it would count up
    const end = Number(timer.end || 0) > start ? 0 : timer.end || 0
    return { ...timer, start, end }
}

// LOOKS

export type Look = "numbers" | "line" | "ring" | "circle"

export function getLook(item: Item): Look {
    if (item.timer?.viewType === "line") return "line"
    if (item.timer?.viewType === "circle") return item.timer.circleMask ? "ring" : "circle"
    return "numbers"
}

export function setLook(item: Item, look: Look): Item {
    const viewType = look === "numbers" ? "time" : look === "line" ? "line" : "circle"
    return { ...item, timer: { ...(item.timer || {}), viewType, circleMask: look === "ring" } as Item["timer"] }
}

// SHADOW

export interface Shadow {
    x: number
    y: number
    soft: number
    color: string
}

// what a text on a slide has without its own, see "Zoomed.svelte"
const SHADOW: Shadow = { x: 2, y: 2, soft: 10, color: "#000000" }
// a comma that is not inside of a color
const NEXT_SHADOW = /,(?![^(]*\))/

export function readShadow(style: string | undefined): Shadow {
    const value = getStyles(style)["text-shadow"]
    if (!value) return SHADOW
    if (value.trim() === "none") return { ...SHADOW, x: 0, y: 0, soft: 0 }

    const parts = parseShadowValue(value.split(NEXT_SHADOW)[0])
    const isNumber = (part: string) => /^[-+.\d]/.test(part)
    const [x, y, soft] = parts.filter(isNumber).map((part) => parseFloat(part) || 0)
    return { x: x || 0, y: y || 0, soft: soft || 0, color: parts.find((part) => !isNumber(part)) || SHADOW.color }
}

export const writeShadow = ({ x, y, soft, color }: Shadow) => `${x}px ${y}px ${soft}px ${color}`

/**
 * A time that is being typed, for the timers it was typed for. A press on another timer selects it before the field is left,
 * so it is stored when the selection changes, or when the field is left.
 */
export function typedTime(store: (ids: string[], seconds: number) => void) {
    let draft: { ids: string[]; seconds: number; text: string } | null = null

    function done() {
        const typed = draft
        draft = null
        if (!typed) return null

        const value = parseTime(typed.text)
        if (value !== null && value !== typed.seconds) store(typed.ids, value)
        return value
    }

    return {
        type: (ids: string[], seconds: number, text: string) => (draft = { ids: draft?.ids || ids, seconds: draft?.seconds ?? seconds, text }),
        select(ids: string[]) {
            if (draft && draft.ids.join() !== ids.join()) done()
        },
        cancel: () => void (draft = null),
        done
    }
}
