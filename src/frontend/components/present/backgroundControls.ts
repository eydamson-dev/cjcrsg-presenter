import type { Media, SlideData } from "../../../types/Show"
import { changeStyle, STYLE_LIMITS } from "./backgroundStyle"
import { isVideoFile, type BackgroundChange } from "./slideBackgrounds"

// Which controls the "Background" tab has, and which slide it shows them for.

export type BackgroundKind = "picture" | "video" | "online" | "input"
export type BackgroundControl = "size" | "x" | "y" | "flip" | keyof typeof STYLE_LIMITS | "loop" | "look"

const INPUTS = ["camera", "screen", "ndi", "omt", "blackmagic", "vdo"]

/** Null without a picture, video, online player or input, like a color. */
export function getBackgroundKind(media: Media | null | undefined, players: { [id: string]: unknown } = {}): BackgroundKind | null {
    const path = media?.path || media?.id
    if (!media || !path) return null

    if (media.type === "player" || players[path]) return "online"
    if (INPUTS.includes(media.type || "")) return "input"
    return isVideoFile({ ...media, path }) ? "video" : "picture"
}

export function getBackgroundControls(kind: BackgroundKind | null, isScripture = false): BackgroundControl[] {
    if (!kind) return []

    // only a file has a size of its own, and a time
    const place: BackgroundControl[] = kind === "picture" || kind === "video" ? ["size", "x", "y"] : []
    // the video of a template always plays over and over
    const playback: BackgroundControl[] = kind !== "video" ? [] : isScripture ? ["speed"] : ["speed", "loop"]

    return [...place, "flip", "dim", "opacity", "blur", "zoom", "contrast", "saturation", ...playback, "look"]
}

// the second row: not the size and not the look
const RESETTABLE = ["dim", "opacity", "blur", "zoom", "contrast", "saturation", "speed"] as const

export function getResetChange(controls: BackgroundControl[]): BackgroundChange {
    const change: BackgroundChange = {}
    RESETTABLE.filter((key) => controls.includes(key)).forEach((key) => (change[key] = STYLE_LIMITS[key][2]))
    if (controls.includes("loop")) change.loop = true
    return change
}

export function canReset(media: Media | null, controls: BackgroundControl[]) {
    const style = changeStyle(media?.style)
    return RESETTABLE.some((key) => controls.includes(key) && style?.[key] !== undefined) || (controls.includes("loop") && media?.loop === false)
}

/** The slide the values are read from: the open one of the chosen slides, or the first of a song, that shows a background. */
export function getControlSlide(layoutSlides: SlideData[], shown: (Media | null)[], indexes: number[] | "all", openIndex = 0) {
    let candidates: number[]
    if (indexes === "all") {
        const all = layoutSlides.map((_, i) => i)
        candidates = [...all.filter((i) => !layoutSlides[i].disabled), ...all.filter((i) => layoutSlides[i].disabled)]
    } else candidates = [...indexes].sort((a, b) => Number(b === openIndex) - Number(a === openIndex))

    return candidates.find((i) => shown[i]) ?? candidates[0] ?? 0
}
