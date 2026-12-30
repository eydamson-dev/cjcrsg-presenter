export type VerseRef = { book: number | string; chapter: number; verse: number }

/** What is on the screen: "bible" can also be a collection, "screens" is the whole selection. */
export type LiveVerses = { bible: string; screens: VerseRef[][]; index: number }

/** The form of "activeScripture.reference". */
export type ScriptureReference = { book: number | string; chapters: (number | string)[]; verses: (number | string)[][] }

/** The verse numbers in Bible order. Not only how many: some Bibles leave out a verse, or have two in one. */
export type BookVerses = { book: number | string; chapters: { chapter: number; verses: number[] }[] }

const isSameBook = (a: VerseRef, b: VerseRef) => String(a.book) === String(b.book)
export const isSameVerse = (a: VerseRef, b: VerseRef) => isSameBook(a, b) && a.chapter === b.chapter && a.verse === b.verse

/** In Bible order, without doubles. */
export function sortVerses(refs: VerseRef[]) {
    const sorted = [...refs].sort((a, b) => Number(a.book) - Number(b.book) || a.chapter - b.chapter || a.verse - b.verse)
    return sorted.filter((ref, i) => !i || !isSameVerse(ref, sorted[i - 1]))
}

/**
 * "7, 14, 16", "16-20" or "36-4:2", without the first chapter.
 * Without "books", verse 1 is taken as the one after the last selected verse of the chapter before.
 */
export function formatVerses(refs: VerseRef[], books: BookVerses[] = [], divider = ":") {
    const ranges: { from: VerseRef; to: VerseRef }[] = []
    sortVerses(refs).forEach((ref) => {
        const last = ranges[ranges.length - 1]
        if (last && isNext(last.to, ref, books)) last.to = ref
        else ranges.push({ from: ref, to: ref })
    })

    let chapter = ranges[0]?.from.chapter
    const getName = (ref: VerseRef) => {
        if (ref.chapter === chapter) return `${ref.verse}`
        chapter = ref.chapter
        return `${chapter}${divider}${ref.verse}`
    }

    return ranges.map(({ from, to }) => (from === to ? getName(from) : `${getName(from)}-${getName(to)}`)).join(", ")
}

function isNext(ref: VerseRef, next: VerseRef, books: BookVerses[]) {
    const known = getNextVerse(ref, books)
    if (known) return isSameVerse(known, next)

    if (!isSameBook(ref, next)) return false
    if (ref.chapter === next.chapter) return next.verse === ref.verse + 1
    return next.chapter === ref.chapter + 1 && next.verse === 1
}

/** Null when there are no verses. A reference has one book, so only the verses of the first one are in it. */
export function toReference(refs: VerseRef[]): ScriptureReference | null {
    const sorted = sortVerses(refs)
    if (!sorted.length) return null

    const inBook = sorted.filter((ref) => isSameBook(ref, sorted[0]))
    const chapters = [...new Set(inBook.map((ref) => ref.chapter))]
    return { book: sorted[0].book, chapters, verses: chapters.map((chapter) => inBook.filter((ref) => ref.chapter === chapter).map((ref) => ref.verse)) }
}

export function fromReference(reference: ScriptureReference | null | undefined): VerseRef[] {
    if (!reference) return []

    const refs = reference.chapters.flatMap((chapter, i) => {
        // an id can also be a part of a verse ("16_1"), or two verses in one ("16-17")
        const verses = (reference.verses[i] || []).map((id) => parseInt(String(id), 10)).filter(Boolean)
        return verses.map((verse) => ({ book: reference.book, chapter: Number(chapter), verse }))
    })
    return sortVerses(refs)
}

/** As many verses on each screen as "fits" allows. One verse is never cut, also when it does not fit. */
export async function splitVerses(refs: VerseRef[], fits: (screen: VerseRef[]) => boolean | Promise<boolean>) {
    const screens: VerseRef[][] = []
    for (const ref of sortVerses(refs)) {
        const last = screens[screens.length - 1]
        if (last && (await fits([...last, ref]))) last.push(ref)
        else screens.push([ref])
    }
    return screens
}

/** Null after the last verse of the Bible. "books" must have the chapter of the verse, and the one after it. */
export function getNextVerse(ref: VerseRef, books: BookVerses[]) {
    return getCloseVerse(ref, books, true)
}

/** Null before the first verse of the Bible. "books" must have the chapter of the verse, and the one before it. */
export function getPreviousVerse(ref: VerseRef, books: BookVerses[]) {
    return getCloseVerse(ref, books, false)
}

function getCloseVerse(ref: VerseRef, books: BookVerses[], next: boolean): VerseRef | null {
    const chapters = books.flatMap(({ book, chapters }) => chapters.filter((a) => a.verses.length).map((a) => ({ ...a, book })))
    const index = chapters.findIndex((a) => String(a.book) === String(ref.book) && a.chapter === ref.chapter)
    if (index < 0) return null

    const verses = chapters[index].verses.filter((verse) => (next ? verse > ref.verse : verse < ref.verse))
    if (verses.length) return { ...ref, verse: next ? verses[0] : verses[verses.length - 1] }

    const close = chapters[index + (next ? 1 : -1)]
    if (!close) return null
    return { book: close.book, chapter: close.chapter, verse: next ? close.verses[0] : close.verses[close.verses.length - 1] }
}
