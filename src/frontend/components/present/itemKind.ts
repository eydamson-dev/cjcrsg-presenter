import type { Show } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { getItemKind } from "../library/kinds"

export type EditorKind = "song" | "slides"

/** Songs are edited as lyrics, everything else slide by slide. */
export function getEditorKind(show: Show, categories: Categories): EditorKind {
    return getItemKind(show, categories) === "song" ? "song" : "slides"
}
