import { derived, get, writable } from "svelte/store"
import type { Show } from "../../../types/Show"
import { activePage, activeShow, categories, focusMode, showsCache } from "../../stores"
import { getEditorKind, type EditorKind } from "./itemKind"

export type PresentScreen = "none" | "loading" | EditorKind

// an item without a category keeps its editor while it's open, even if its first verse is added
const openedKinds = new Map<string, { source: string; kind: EditorKind }>()

/** The editor that is open next to the live slides on the Present page. Other items, like videos, have none. */
export const presentScreen = derived([activePage, activeShow, focusMode, showsCache, categories], ([page, active, isFocusMode, shows, allCategories]): PresentScreen => {
    if (page !== "show" || isFocusMode || !active || (active.type || "show") !== "show") return "none"

    const show: Show | undefined = shows[active.id]
    if (!show) return "loading"
    if (show.reference?.type === "lessons") return "none"

    const source = JSON.stringify([show.settings?.editor, show.category, allCategories[show.category || ""]?.icon, show.reference?.type])
    const opened = openedKinds.get(active.id)
    if (opened?.source === source) return opened.kind

    const kind = getEditorKind(show, allCategories)
    openedKinds.set(active.id, { source, kind })
    return kind
})

/** Shows the groups, metadata and media in place of the live slides. */
export const detailsOpened = writable(false)

/** If the slide editor is open, on the Edit page or on the Present page. */
export function isEditingSlides() {
    return get(activePage) === "edit" || get(presentScreen) === "slides"
}
