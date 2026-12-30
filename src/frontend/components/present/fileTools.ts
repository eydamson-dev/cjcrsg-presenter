import { writable } from "svelte/store"
import type { MediaStyle } from "../../../types/Main"
import type { Playing } from "./playingTools"

// The tools of a picture or video in the service. Most settings belong to the file, Repeat and Sound Off to the item in the service.

/** The video in the large preview, which "Play" works on. Empty while it can't be played on its own. */
export const previewVideo = writable<{ isPlaying: boolean; toggle: () => void } | null>(null)

export const WITH_SONG = [
    { value: "", label: "present.size_auto" },
    { value: "background", label: "present.behind_the_words" },
    { value: "foreground", label: "present.in_place_of_words" }
]
export const PITCHES = [
    { value: -2, label: "present.pitch_lower" },
    { value: 0, label: "color.normal" },
    { value: 2, label: "present.pitch_higher" }
]
/** seconds */
export const SMOOTH_REPEATS = [0, 1, 2, 5]

export interface ServiceSettings {
    loop?: boolean
    muted?: boolean
}
/** A key that is empty is removed. */
export interface FileChange {
    file: { [key: string]: unknown }
    item: ServiceSettings
}

/** What a video that is put on the screen gets, for the settings that are named in "changed". */
export function getScreenPlaying(item: ServiceSettings | undefined, layerType: string, changed: ServiceSettings): ServiceSettings {
    // a video behind the words is repeated and has no sound, when the service does not say otherwise
    const isBackground = layerType === "background"
    const all = { loop: item?.loop ?? isBackground, muted: item?.muted ?? isBackground }
    return Object.fromEntries((Object.keys(changed) as (keyof ServiceSettings)[]).map((key) => [key, all[key]]))
}

export function getFileValues(file: MediaStyle & { pitch?: number }, item: ServiceSettings | undefined, layerType: string) {
    // a video behind the words is repeated and has no sound, when the service does not say otherwise
    const isBackground = layerType === "background"
    const muted = item?.muted ?? isBackground
    const playing: Playing = {
        loop: item?.loop ?? isBackground,
        volume: muted ? 0 : Number(file.volume ?? 1),
        speed: Number(file.speed) || 1,
        fromTime: Number(file.fromTime) || 0,
        toTime: Number(file.toTime) || 0
    }

    return { fit: String(file.fit || ""), withSong: String(file.videoType || ""), filter: String(file.filter || ""), pitch: Number(file.pitch) || 0, softLoop: Number(file.softLoop) || 0, playing }
}

export function getPlayingChange({ loop, volume, ...file }: Partial<Playing>): FileChange {
    const change: FileChange = { file, item: {} }
    if (loop !== undefined) change.item.loop = loop
    if (volume !== undefined) {
        change.item.muted = volume === 0
        // "Off" keeps how loud it was
        if (volume) change.file.volume = volume
    }
    return change
}

const ROW_FILE_KEYS = ["speed", "volume", "fromTime", "toTime"]

export const resetPlayingRow = (): FileChange => ({ file: Object.fromEntries(ROW_FILE_KEYS.map((key) => [key, undefined])), item: { loop: undefined, muted: undefined } })

export const hasOwnPlayingRow = (file: { [key: string]: any }, item: ServiceSettings | undefined) => ROW_FILE_KEYS.some((key) => file[key] !== undefined) || item?.loop !== undefined || item?.muted !== undefined

export function changeKeys(target: object, changes: object) {
    Object.entries(changes).forEach(([key, value]) => {
        if (value === undefined || value === "") delete target[key]
        else target[key] = value
    })
}

/** Not more than half of the video, when it's known how long it is. */
export const getSoftLoop = (seconds: number, duration: number) => (duration > 0 ? Math.min(seconds, Math.floor(duration / 2)) : seconds)
