// The size of the slides in the strip under the big slide: a bigger size has fewer slides in a row.

export const SLIDE_SIZE = { min: 1, max: 7, default: 5 }

export function clampSlideSize(size: number) {
    return Math.max(SLIDE_SIZE.min, Math.min(SLIDE_SIZE.max, size))
}

/** The stored size, or the start when nothing usable is stored */
export function getSlideSize(stored: unknown) {
    const size = Number(stored)
    return Number.isInteger(size) && size === clampSlideSize(size) ? size : SLIDE_SIZE.default
}

/** From 9 slides in a row (size 1) to 3 (size 7) */
export function getColumns(size: number) {
    return 10 - clampSlideSize(size)
}
