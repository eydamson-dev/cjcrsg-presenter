/** The narrowest the chapters can be dragged to, in each look. 130 is two in a row beside a scrollbar. */
export const MIN_CHAPTERS_WIDTH = 130
export const MIN_CHAPTER_LIST_WIDTH = 70
/** What the chapters leave for the books. */
export const MIN_BOOKS_WIDTH = 170

/** A width for the chapters that fits in a row where books and chapters share `available` pixels. */
export function limitChapterWidth(width: number, available: number, isList: boolean) {
    const min = isList ? MIN_CHAPTER_LIST_WIDTH : MIN_CHAPTERS_WIDTH
    return Math.round(Math.max(min, Math.min(width, available - MIN_BOOKS_WIDTH)))
}
