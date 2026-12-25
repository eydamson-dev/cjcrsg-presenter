import { derived, get, writable } from "svelte/store"
import type { TopViews } from "../../../types/Tabs"
import { activeEdit, activePage, overlays, templates } from "../../stores"
import { isTextItem } from "../present/textStyles"

// The editor has no tab. It opens from an item, and goes back to the page it was opened from.

/** The page to go back to. Its tab stays marked while the editor is open. */
export const editorOpenedFrom = writable<TopViews>("show")

let previousPage: TopViews = "show"
activePage.subscribe((page) => {
    if (page === "edit" && previousPage !== "edit") editorOpenedFrom.set(previousPage)
    previousPage = page
})

export function closeEditor() {
    activePage.set(get(editorOpenedFrom))
}

/** The text controls above an overlay or template are enough most of the time, so the rest is behind a button. */
export const allToolsOpened = writable(false)

/** If there is text in the overlay or template that is edited. A clock, for example, only has its own tools. */
export const hasSimpleTools = derived([activeEdit, overlays, templates], ([edit, allOverlays, allTemplates]) => {
    const item = edit.type === "overlay" ? allOverlays[edit.id || ""] : edit.type === "template" ? allTemplates[edit.id || ""] : null
    if (!item) return false

    const selected = edit.items.length ? edit.items.map((i) => item.items[i]) : item.items
    return selected.some((a) => isTextItem(a))
})
