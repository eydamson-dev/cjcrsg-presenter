// While the Media tab is open the text tools of a presentation are folded to their tabs, to leave room for the slide.

/** Whether a tool tab is kept open above the Media tab. "pressed" is the tab that was just pressed. */
export function keepOpened(mediaOpen: boolean, opened: boolean, active: string, pressed?: string) {
    if (!mediaOpen) return false
    if (pressed === undefined) return opened
    // pressing the open tab again folds it
    return !(opened && pressed === active)
}

/** The tab whose tools are shown. Empty when they are folded. */
export function getOpenTool(mediaOpen: boolean, opened: boolean, active: string) {
    return mediaOpen && !opened ? "" : active
}
