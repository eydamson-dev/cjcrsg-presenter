import type { Show, TrimmedShow } from "./Show"

const SONG_GROUPS = ["verse", "pre_chorus", "chorus", "post_chorus", "bridge", "refrain", "tag"]

export type KindInfo = Pick<TrimmedShow, "editor" | "hasSongParts">

/**
 * What the list of shows keeps, to tell songs and presentations apart without opening the files.
 * Add it last in every place that copies a show into the list, so equal entries are equal as text too.
 */
export function getKindInfo(show: Show): KindInfo {
    // scripture, calendar etc. always have slides
    const editor = show.settings?.editor || (show.reference?.type ? "slides" : undefined)
    const hasSongParts = Object.values(show.slides || {}).some((slide) => SONG_GROUPS.includes(slide?.globalGroup || ""))
    return editor ? { editor, hasSongParts } : { hasSongParts }
}
