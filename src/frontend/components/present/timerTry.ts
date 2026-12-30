import { writable } from "svelte/store"

// "Play" and "Last seconds" run a timer in the editor only. The real timers and the screen don't know of it.

export const timerTry = writable<{ id: string; time: number; from: "start" | "last" } | null>(null)

/** How long it goes on after the end. */
const AFTER = 5

let interval: NodeJS.Timeout | null = null

export function startTry(id: string, from: "start" | "last", time: number, end: number, overflow: boolean) {
    stopTry()
    const step = end > time ? 1 : -1
    let after = 0

    timerTry.set({ id, time, from })
    interval = setInterval(() => {
        time += step
        if (step * (time - end) >= 0) after++
        if (after > AFTER) return stopTry()
        timerTry.set({ id, time: !overflow && step * (time - end) > 0 ? end : time, from })
    }, 1000)
}

export function stopTry() {
    if (interval) clearInterval(interval)
    interval = null
    timerTry.set(null)
}
