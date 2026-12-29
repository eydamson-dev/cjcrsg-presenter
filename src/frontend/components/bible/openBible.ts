import { derived, get, writable } from "svelte/store"
import { activePage, activeScripture, drawerTabsData, scriptures } from "../../stores"
import { newToast, wait } from "../../utils/common"
import { createScriptureShow, formatBibleText, getVerseIdParts, loadJsonBible, scriptureRangeSelect } from "../drawer/bible/scripture"
import { setDrawerTabData } from "../helpers/historyHelpers"
import { canAddToService } from "../service/openService"
import { formatVerses, type ScriptureReference } from "./verseList"

type BookNumber = number | string

export type BibleBook = { number: BookNumber; name: string; color: string; category: string }
/** "id" is also "16-17", when a Bible has two verses in one. */
export type BibleVerse = { id: string; number: number; endNumber: number; html: string }

export type OpenedBible = {
    id: string
    books: BibleBook[]
    book: BookNumber | null
    chapters: number[]
    chapter: number | null
    verses: BibleVerse[] | null // null while it is loading, or when it failed
    copyright: string
    error: "" | "missing" | "failed"
}

const EMPTY: OpenedBible = { id: "", books: [], book: null, chapters: [], chapter: null, verses: null, copyright: "", error: "" }
const LOAD_TIMEOUT = 20000

/** What the Bible page shows. The selected verses are in "activeScripture". */
export const openedBible = writable<OpenedBible>(EMPTY)

/** The words in the search field of the page. */
export const bibleSearch = writable("")

// THE OPEN BIBLE

function getOpenTab(tabs = get(drawerTabsData), all = get(scriptures)) {
    const id = tabs.scripture?.activeSubTab || ""
    if (all[id]) return id

    // none was opened yet, or it was removed
    const ids = Object.keys(all)
    return ids.find((a) => all[a].favorite) || ids[0] || ""
}

/** The Bible to read. In a collection that is one of its Bibles. Empty when there are none. */
export const openBibleId = derived([drawerTabsData, scriptures], ([tabs, all]) => {
    const tab = getOpenTab(tabs, all)
    const collection = all[tab]?.collection
    if (!collection) return tab

    const versions = collection.versions || []
    return versions[collection.previewIndex || 0] || versions[0] || tab
})

/** Opens the page, with these verses selected or these words in the search field. */
export function openBiblePage({ search, reference }: { search?: string; reference?: ScriptureReference } = {}) {
    if (search !== undefined) bibleSearch.set(search)
    // the page reads it when it opens
    if (reference) activeScripture.set({ id: get(openBibleId), reference })
    activePage.set("bible")

    return reference ? openSelection() : Promise.resolve(true)
}

/** Opens the chapter of the selected verses, or the first one of the Bible. */
export function openSelection() {
    const reference = get(activeScripture).reference
    return openChapter(reference?.book, reference?.chapters[reference.chapters.length - 1])
}

let latest = 0

/**
 * Opens a chapter of the open Bible, or the first one there is. Verses that are selected in another chapter of the book stay selected.
 * Returns if it was opened: false if it failed, or if something else was opened meanwhile.
 */
export async function openChapter(bookNumber?: BookNumber | null, chapterNumber?: BookNumber | null): Promise<boolean> {
    const loadId = ++latest
    const isStale = () => loadId !== latest
    const update = (data: Partial<OpenedBible>) => openedBible.update((a) => ({ ...a, ...data }))

    // the rest of the app reads it from here
    const tab = getOpenTab()
    if (tab !== (get(drawerTabsData).scripture?.activeSubTab || "")) setDrawerTabData("scripture", tab)

    const id = get(openBibleId)
    const previous = get(openedBible)
    const isSameBook = previous.id === id && String(previous.book) === String(bookNumber)
    openedBible.set({
        ...(previous.id === id ? previous : { ...EMPTY, id }),
        book: bookNumber ?? null,
        chapters: isSameBook ? previous.chapters : [],
        chapter: Number(chapterNumber) || null,
        verses: null,
        error: ""
    })
    if (!id) return false

    try {
        const bible = await inTime(loadJsonBible(id))
        if (isStale()) return false
        if (!bible?.data.books?.length) {
            update({ error: "missing" })
            return false
        }

        const booksData = bible.getBooksData()
        const books = bible.data.books.map((a, i) => ({ number: a.number, name: a.name, color: booksData[i]?.category?.color || "", category: booksData[i]?.category?.id || "" }))
        const number = (books.find((a) => String(a.number) === String(bookNumber)) || books[0]).number
        update({ books, book: number, copyright: get(scriptures)[id]?.copyright || bible.data.metadata?.copyright || "" })

        const book = await inTime(bible.getBook(number))
        if (isStale()) return false
        const chapters = book.data.chapters.map((a) => Number(a?.number)).filter(Boolean)
        if (!chapters.length) throw new Error("The book has no chapters")
        const chapter = chapters.includes(Number(chapterNumber)) ? Number(chapterNumber) : chapters[0]
        update({ chapters, chapter })

        const chapterData = await inTime(book.getChapter(chapter))
        if (isStale()) return false
        const verses = chapterData.data.verses.map((a): BibleVerse => {
            const endNumber = Number(a.endNumber) || 0
            return { id: `${a.number}${endNumber ? `-${endNumber}` : ""}`, number: Number(a.number), endNumber, html: formatBibleText(chapterData.getVerse(a.number).getHTML(), true) }
        })
        update({ verses })
        keepSelection()
        return true
    } catch (err) {
        console.error("Could not open the chapter:", err)
        if (!isStale()) update({ error: "failed" })
        return false
    }
}

// a request without an answer should not load forever
function inTime<T>(promise: T): Promise<Awaited<T>> {
    const timeout = wait(LOAD_TIMEOUT).then(() => {
        throw new Error("It took too long")
    })
    return Promise.race([promise, timeout])
}

// THE SELECTION

type Keys = { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }
type SelectedChapter = { chapter: number; verses: BookNumber[] }

function getSelectedChapters(): SelectedChapter[] {
    const { book } = get(openedBible)
    const reference = get(activeScripture).reference
    // a reference has one book
    if (!reference || String(reference.book) !== String(book)) return []
    return reference.chapters.map((chapter, i) => ({ chapter: Number(chapter), verses: reference.verses[i] || [] }))
}

function setSelection(selection: SelectedChapter[]) {
    const { id, book, chapter } = get(openedBible)
    if (book === null || chapter === null) return

    const selected = selection.filter((a) => a.verses.length).sort((a, b) => a.chapter - b.chapter)
    // the open chapter is still known when nothing is selected
    const chapters = selected.length ? selected : [{ chapter, verses: [] }]
    activeScripture.set({ id, reference: { book, chapters: chapters.map((a) => a.chapter), verses: chapters.map((a) => a.verses) } })
}

// verses can be missing in another Bible, or be two in one, and the parts of a long verse are not used here
function toVerseIds(verses: BibleVerse[], ids: BookNumber[]) {
    const found = ids.map((id) => {
        const { id: number } = getVerseIdParts(id)
        return verses.find((a) => number >= a.number && number <= (a.endNumber || a.number))?.id
    })
    return [...new Set(found.filter((id): id is string => !!id))]
}

function keepSelection() {
    const { chapter, verses } = get(openedBible)
    setSelection(getSelectedChapters().map((a) => (a.chapter === chapter ? { chapter, verses: toVerseIds(verses || [], a.verses) } : a)))
}

/** Selects a verse of the open chapter. Ctrl adds or removes it, Shift selects up to there. */
export function selectVerses(id: BookNumber, { ctrlKey, metaKey, shiftKey }: Keys = {}) {
    const { chapter, verses } = get(openedBible)
    if (chapter === null || !verses) return

    const isAdding = ctrlKey || metaKey || shiftKey
    const selection = isAdding ? getSelectedChapters() : []
    const toNumber = (verse: BookNumber) => String(getVerseIdParts(verse).id)
    const own = (selection.find((a) => a.chapter === chapter)?.verses || []).map(toNumber)

    // Shift has no start in this chapter yet
    const isFirst = !isAdding || (!own.length && !ctrlKey && !metaKey)
    const available = verses.map((a) => ({ id: String(a.number) }))
    const numbers = isFirst ? [toNumber(id)] : scriptureRangeSelect({ ctrlKey, metaKey, shiftKey }, own, toNumber(id), available)

    setSelection([...selection.filter((a) => a.chapter !== chapter), { chapter, verses: toVerseIds(verses, numbers) }])
}

/** Selects all of the open chapter. */
export function selectChapter() {
    const { chapter, verses } = get(openedBible)
    if (chapter !== null && verses) setSelection([{ chapter, verses: verses.map((a) => a.id) }])
}

export function clearSelection() {
    setSelection([])
}

/** "3:7, 14, 16" */
export function getSelectionName(reference: ScriptureReference | undefined, opened: OpenedBible, divider = ":") {
    if (!reference?.verses.some((a) => a.length)) return ""

    const getNumbers = (number: number, endNumber: number) => Array.from({ length: Math.max(1, endNumber - number + 1) }, (_, i) => number + i)
    const { book } = reference
    const refs = reference.chapters.flatMap((chapter, i) =>
        (reference.verses[i] || []).flatMap((id) => {
            const parts = getVerseIdParts(id)
            return getNumbers(parts.id, parts.endNumber).map((verse) => ({ book, chapter: Number(chapter), verse }))
        })
    )

    // some Bibles leave out a verse
    const isOpen = opened.verses && opened.chapter !== null && String(opened.book) === String(book)
    const books = isOpen ? [{ book, chapters: [{ chapter: opened.chapter!, verses: opened.verses!.flatMap((a) => getNumbers(a.number, a.endNumber)) }] }] : []
    return `${Math.min(...refs.map((ref) => ref.chapter))}${divider}${formatVerses(refs, books, divider)}`
}

// ADD

let isAdding = false

/** Adds the selected verses to the open service. The page stays open, and the screen stays the same. */
export async function addVersesToService() {
    if (isAdding || !get(activeScripture).reference?.verses.some((a) => a.length)) return false
    if (!get(canAddToService)) {
        newToast("bible.no_service")
        return false
    }

    isAdding = true
    let isAdded = false
    try {
        isAdded = await createScriptureShow()
    } catch (err) {
        console.error("Could not add the verses:", err)
    }
    isAdding = false

    if (!isAdded) newToast("bible.not_added")
    return isAdded
}
