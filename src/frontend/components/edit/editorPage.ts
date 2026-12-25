import { get, writable } from "svelte/store"
import type { TopViews } from "../../../types/Tabs"
import { activePage } from "../../stores"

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
