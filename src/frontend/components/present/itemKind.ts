import type { Show } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"

export type EditorKind = "song" | "slides"

const SONG_GROUPS = ["verse", "pre_chorus", "chorus", "post_chorus", "bridge", "refrain", "tag"]

/** Songs are edited as lyrics, everything else slide by slide. */
export function getEditorKind(show: Show, categories: Categories): EditorKind {
    // chosen by the user
    if (show.settings?.editor) return show.settings.editor === "lyrics" ? "song" : "slides"

    // scripture, calendar etc.
    if (show.reference?.type) return "slides"

    const categoryId = show.category || ""
    const icon = categories[categoryId]?.icon
    if (categoryId === "song" || icon === "song") return "song"
    if (categoryId === "presentation" || icon === "presentation") return "slides"

    return Object.values(show.slides || {}).some((slide) => SONG_GROUPS.includes(slide?.globalGroup || "")) ? "song" : "slides"
}
