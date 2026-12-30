import { writable } from "svelte/store"

/** The slides of the open presentation that are ticked in the slide picker. The indexes are places in the arrangement. */
export const tickedSlides = writable<{ showId: string; indexes: number[] }>({ showId: "", indexes: [] })

/** The slides a change is for: the ticked ones, and always the open one. */
export function getTickedIndexes(showId: string, ticked: { showId: string; indexes: number[] }, openIndex: number, count: number) {
    // ticks of another show would change slides nobody has chosen
    const indexes = [...(ticked.showId === showId ? ticked.indexes : []), openIndex]
    return [...new Set(indexes)].filter((i) => Number.isInteger(i) && i >= 0 && i < count).sort((a, b) => a - b)
}

/** Slides can also be ticked while the Background tab is open, not only the Media tab. */
export const backgroundTabOpen = writable(false)

export function clearTicks() {
    tickedSlides.set({ showId: "", indexes: [] })
}

/** Ticks or unticks one slide. The open slide is always ticked, so it stays as it is. */
export function toggleTick(showId: string, index: number, openIndex: number) {
    if (index === openIndex) return

    tickedSlides.update((ticked) => {
        const indexes = ticked.showId === showId ? ticked.indexes : []
        return { showId, indexes: indexes.includes(index) ? indexes.filter((i) => i !== index) : [...indexes, index] }
    })
}

/** Ticks all slides from the open one to this one. */
export function tickRange(showId: string, index: number, openIndex: number) {
    const start = Math.min(index, openIndex)
    const range = Array.from({ length: Math.abs(index - openIndex) + 1 }, (_, i) => start + i)
    tickedSlides.update((ticked) => ({ showId, indexes: [...new Set([...(ticked.showId === showId ? ticked.indexes : []), ...range])] }))
}

export function tickAll(showId: string, count: number) {
    tickedSlides.set({ showId, indexes: Array.from({ length: count }, (_, i) => i) })
}

/**
 * Ticks are places in the arrangement. Call this with everything that decides what is at a place:
 * the ticks are removed when it changes, so they never point at another slide.
 */
export function createTickGuard() {
    let last: string | null = null
    return (showId: string, layoutId: string, slideIds: string[], mediaOpen: boolean) => {
        const key = JSON.stringify([showId, layoutId, slideIds, mediaOpen])
        if (key === last) return

        last = key
        clearTicks()
    }
}
