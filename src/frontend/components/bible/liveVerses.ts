import { writable } from "svelte/store"
import type { BibleVerse } from "./openBible"
import { isSameVerse, type LiveVerses, sortVerses, type VerseRef } from "./verseList"

/** "history" lays the verses that have been shown over the books of the Bible page. */
export const bibleSide = writable<"verses" | "history">("verses")

export function toggleHistory() {
    bibleSide.update((a) => (a === "history" ? "verses" : "history"))
}

type OpenChapter = { book: number | string | null; chapter: number | null; verses: BibleVerse[] | null }

export type LiveRow = { heading: "next" | "then" } | { heading?: undefined; verse: BibleVerse; isLive: boolean; isSelected: boolean }

/**
 * The verses of the open chapter, in Bible order. When the verses on the screen are split, the other screens
 * that are still to come are listed right after the ones on the screen.
 */
export function getLiveRows({ book, chapter, verses }: OpenChapter, live: LiveVerses | null, selected: VerseRef[]): LiveRow[] {
    const all = verses || []
    // some Bibles have two verses in one
    const has = (verse: BibleVerse, refs: VerseRef[]) => refs.some((ref) => String(ref.book) === String(book) && ref.chapter === chapter && ref.verse >= verse.number && ref.verse <= (verse.endNumber || verse.number))

    const current = live?.screens[live.index] || []
    const toRow = (verse: BibleVerse): LiveRow => ({ verse, isLive: has(verse, current), isSelected: has(verse, selected) })
    if (!live || live.screens.length < 2) return all.map(toRow)

    const shown = all.filter((verse) => has(verse, current))
    const next = all.filter((verse) => !shown.includes(verse) && has(verse, live.screens[live.index + 1] || []))
    const later = live.screens.slice(live.index + 2).flat()
    const then = all.filter((verse) => !shown.includes(verse) && !next.includes(verse) && has(verse, later))

    const grouped = [...shown, ...next, ...then]
    if (!grouped.length) return all.map(toRow)

    const start = all.indexOf(grouped[0])
    const others = (list: BibleVerse[]) => list.filter((verse) => !grouped.includes(verse)).map(toRow)
    const group = (heading: "next" | "then", list: BibleVerse[]): LiveRow[] => (list.length ? [{ heading }, ...list.map(toRow)] : [])

    return [...others(all.slice(0, start)), ...shown.map(toRow), ...group("next", next), ...group("then", then), ...others(all.slice(start))]
}

/** The row to have in view when something was opened: the first selected verse, or else the one on the screen. -1 for neither. */
export function getRowToOpen(rows: LiveRow[]) {
    const selected = rows.findIndex((row) => !row.heading && row.isSelected)
    return selected < 0 ? rows.findIndex((row) => !row.heading && row.isLive) : selected
}

/** If exactly these verses of this Bible are on the screen, or on its other screens. */
export function isSelectionLive(selected: VerseRef[], live: LiveVerses | null, bible: string) {
    if (!live || live.bible !== bible) return false

    const shown = sortVerses(live.screens.flat())
    const sorted = sortVerses(selected)
    return shown.length === sorted.length && shown.every((ref, i) => isSameVerse(ref, sorted[i]))
}

/**
 * The chapter to open, when the screen has moved on from the open chapter to another one, like with Next.
 * Null if the page should stay where it is.
 */
export function getChapterToFollow(previous: LiveVerses | null, live: LiveVerses | null, open: OpenChapter, selected: VerseRef[]) {
    const before = previous?.screens[previous.index]
    const now = live?.screens[live.index]
    if (!previous || !live || !before || !now?.length) return null

    const isOpen = (ref: VerseRef) => String(ref.book) === String(open.book) && ref.chapter === open.chapter
    if (!before.some(isOpen) || now.some(isOpen)) return null

    // the selection was chosen to be shown, and it can start in a chapter before the open one
    const isNewChoice = JSON.stringify(previous.screens) !== JSON.stringify(live.screens)
    if (isNewChoice && isSelectionLive(selected, live, live.bible)) return null

    return { book: now[0].book, chapter: now[0].chapter }
}

/**
 * The verse to select, when the one selected verse was on the screen and another one has taken its place, like with Next.
 * Null if the selection should stay.
 */
export function getSelectionToFollow(previous: LiveVerses | null, live: LiveVerses | null, selected: VerseRef[]) {
    if (!previous || !live || selected.length !== 1 || !isSelectionLive(selected, previous, previous.bible)) return null
    if (live.bible !== previous.bible || live.screens.length !== 1 || live.screens[0].length !== 1) return null

    const verse = live.screens[0][0]
    return isSameVerse(verse, selected[0]) ? null : verse
}
