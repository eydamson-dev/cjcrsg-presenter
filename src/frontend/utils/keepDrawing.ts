import { flush } from "svelte/internal"

// When a component fails while it is drawn, Svelte 3 never draws again: it still waits for the update that stopped.
// The window then looks frozen, and can't even ask to save when it is closed. Finishing that update starts it again.

const MAX_TRIES = 20

export function keepDrawing(finishUpdate: () => void = flush) {
    // each try goes on after the part that failed
    for (let i = 0; i < MAX_TRIES; i++) {
        try {
            finishUpdate()
            return true
        } catch (err) {
            console.error("Could not draw a part of the window:", err)
        }
    }
    return false
}
