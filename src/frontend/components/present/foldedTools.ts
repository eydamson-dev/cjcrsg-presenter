import { derived, get } from "svelte/store"
import { special } from "../../stores"

// The tools at the top of an editor are folded to their tabs when the user hides them (one choice for all pages),
// and in a presentation also while the Media tab is open, to leave room for the slide.

export const toolsHidden = derived(special, ($special) => $special.toolsHidden === true)

export function setToolsHidden(hidden: boolean) {
    // every press on a tab comes here, so nothing changes when it is so already
    if ((get(special).toolsHidden === true) === hidden) return
    special.update((a) => ({ ...a, toolsHidden: hidden }))
}

/** Whether a tool tab is kept open above the Media tab. "pressed" is the tab that was just pressed. */
export function keepOpened(mediaOpen: boolean, opened: boolean, active: string, pressed?: string) {
    if (!mediaOpen) return false
    if (pressed === undefined) return opened
    // pressing the open tab again folds it
    return !(opened && pressed === active)
}

/** The tab whose tools are shown. Empty when they are folded. */
export function getOpenTool(hidden: boolean, mediaOpen: boolean, opened: boolean, active: string) {
    return hidden || (mediaOpen && !opened) ? "" : active
}
