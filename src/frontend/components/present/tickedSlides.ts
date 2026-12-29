import { writable } from "svelte/store"

/** The slides of the open presentation that are ticked in the slide picker. The indexes are places in the arrangement. */
export const tickedSlides = writable<{ showId: string; indexes: number[] }>({ showId: "", indexes: [] })

/** The slides a change is for: the ticked ones, and always the open one. */
export function getTickedIndexes(showId: string, ticked: { showId: string; indexes: number[] }, openIndex: number, count: number) {
    // ticks of another show would change slides nobody has chosen
    const indexes = [...(ticked.showId === showId ? ticked.indexes : []), openIndex]
    return [...new Set(indexes)].filter((i) => Number.isInteger(i) && i >= 0 && i < count).sort((a, b) => a - b)
}
