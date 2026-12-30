import { writable } from "svelte/store"
import type { Item } from "../../../types/Show"
import { LOOKS } from "./backgroundStyle"

// What the tools of a picture or video in a box work with: how a video plays, its two ends, and the filters.

/** The place of the item on the open slide whose crop is open, or that is being played in the editor. */
export const openedCrop = writable<number | null>(null)
export const playingItem = writable<number | null>(null)

// PLAYING

export const SOUNDS = [
    { value: 0, label: "present.sound_off" },
    { value: 0.4, label: "present.sound_quiet" },
    { value: 1, label: "color.normal" },
    { value: 1.25, label: "present.sound_loud" }
]
export const SPEEDS = [
    { value: 0.5, label: "present.speed_slow" },
    { value: 1, label: "color.normal" },
    { value: 1.5, label: "present.speed_fast" }
]

/** None is lit for a value that has no button. */
export function litValue(options: { value: number }[], value: number): number[] {
    return options.some((option) => option.value === value) ? [value] : []
}

export interface Playing {
    loop: boolean
    volume: number
    speed: number
    fromTime: number
    /** 0 is the end of the video */
    toTime: number
}

export const PLAYING_KEYS: (keyof Playing)[] = ["loop", "volume", "speed", "fromTime", "toTime"]

/** What the item does not set itself is as the file says. */
export function getPlaying(item: Partial<Item> | undefined, file: { [key: string]: any } = {}): Playing {
    return {
        loop: (item?.loop ?? file.loop) !== false,
        volume: Number(item?.volume ?? file.volume ?? 1),
        speed: Number(item?.speed ?? (Number(file.speed) || 1)),
        fromTime: Number(item?.fromTime ?? file.fromTime ?? 0),
        toTime: Number(item?.toTime ?? file.toTime ?? 0)
    }
}

export const hasOwnPlaying = (items: Item[]) => items.some((item) => PLAYING_KEYS.some((key) => item[key] !== undefined))

// START AND END

export function timeText(seconds: number) {
    const total = Math.max(0, Math.floor(seconds || 0))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor(total / 60) % 60
    const rest = String(total % 60).padStart(2, "0")
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`
}

export interface Ends {
    from: number
    to: number
}

/** At least this long is played */
const SHORTEST = 1

/** Both ends in seconds, also when the video is shorter than the stored ones. */
export function getEnds(fromTime: number, toTime: number, duration: number): Ends {
    const to = toTime > 0 ? Math.min(duration, Math.max(SHORTEST, toTime)) : duration
    return { from: Math.max(0, Math.min(fromTime, to - SHORTEST)), to }
}

/** Moves one end, which stops before it gets to the other one. */
export function moveEnd(ends: Ends, which: "from" | "to", seconds: number, duration: number): Ends {
    if (which === "from") return { from: Math.max(0, Math.min(Math.round(seconds), ends.to - SHORTEST)), to: ends.to }

    const to = seconds >= duration ? duration : Math.round(seconds)
    return { from: ends.from, to: Math.min(duration, Math.max(to, ends.from + SHORTEST)) }
}

/** The end of the video is stored as 0. */
export const storedEnds = ({ from, to }: Ends, duration: number) => ({ fromTime: from, toTime: to >= duration ? 0 : to })

// FILTERS

// A picture in a box has one "filter" text. The picked filter is at its end, so the colors before it can be changed on their own.

export function splitLook(filter = ""): { own: string; look: string } {
    const text = filter === "none" ? "" : filter.trim()
    const found = LOOKS.find((a) => a.filter && (text === a.filter || text.endsWith(` ${a.filter}`)))
    if (!found) return { own: text, look: "normal" }
    return { own: text.slice(0, -found.filter.length).trim(), look: found.name }
}

export function joinLook(own: string, look: string) {
    const filter = LOOKS.find((a) => a.name === look)?.filter || ""
    return [own, filter].filter(Boolean).join(" ")
}

// ANOTHER PICTURE

export type Source = { src: string } | { device: NonNullable<Item["device"]> }

/** The same box with another file or a camera. What was cut off and the two ends belonged to the old one. */
export function changeSource(item: Item, source: Source): Item {
    const { src: _src, device: _device, mediaType: _type, cropping: _crop, fromTime: _from, toTime: _to, ...box } = item
    if ("device" in source) return { ...box, type: "media", mediaType: "input", device: source.device }
    return { ...box, type: "media", src: source.src }
}
