// The height of the slides under the big slide. When the window or the drawer gets smaller, the CSS shrinks them again.

export const MIN_PANEL = 90
/** 120 for the big slide, and the space around it */
export const MIN_EDITOR = 144

export type DragStart = { y: number; panel: number; editor: number }

/** The height after the line at the top of the panel is dragged to "y". The panel and the editor share their room. */
export function draggedHeight(start: DragStart, y: number) {
    const max = start.panel + start.editor - MIN_EDITOR
    return Math.round(Math.max(MIN_PANEL, Math.min(max, start.panel + start.y - y)))
}
