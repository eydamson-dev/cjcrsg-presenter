import { derived, get, writable } from "svelte/store"
import type { Show } from "../../../types/Show"
import type { BibleCategories } from "../../../types/Tabs"
import { activePage, activeScripture, activeShow, drawerTabsData, scriptures, showsCache } from "../../stores"
import { newToast, wait } from "../../utils/common"
import { createScriptureShow, formatBibleText, getVerseIdParts, loadJsonBible, scriptureRangeSelect } from "../drawer/bible/scripture"
import { setDrawerTabData } from "../helpers/historyHelpers"
import { loadShows } from "../helpers/setShow"
import { canAddToService, openService } from "../service/openService"
import { formatVerses, type ScriptureReference, toReference, type VerseRef } from "./verseList"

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

/** Set when the search field of the page should get the cursor. */
export const searchWanted = writable(false)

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
    if (search !== undefined) {
        bibleSearch.set(search)
        searchWanted.set(true)
    }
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
let wanted: Parameters<typeof openChapter> = []

/** Tries the last chapter again, after an error. */
export const reopenChapter = () => openChapter(...wanted)

/**
 * Opens a chapter of the open Bible, or the first one there is. "last" is the last one of the book. Verses that are selected in another chapter of the book stay selected.
 * Returns if it was opened: false if it failed, or if something else was opened meanwhile.
 */
export async function openChapter(bookNumber?: BookNumber | null, chapterNumber?: BookNumber | null): Promise<boolean> {
    const loadId = ++latest
    wanted = [bookNumber, chapterNumber]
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
        const first = chapterNumber === "last" ? chapters[chapters.length - 1] : chapters[0]
        const chapter = chapters.includes(Number(chapterNumber)) ? Number(chapterNumber) : first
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

/** The chapter before or after the open one, also in the book beside it. Null at the ends of the Bible, and while the book is loading. */
export function getCloseChapter({ books, book, chapters, chapter }: OpenedBible, step: 1 | -1): { book: BookNumber; chapter: BookNumber } | null {
    const index = chapters.findIndex((a) => a === chapter)
    const bookIndex = books.findIndex((a) => String(a.number) === String(book))
    if (index < 0 || bookIndex < 0) return null

    const close = chapters[index + step]
    if (close) return { book: books[bookIndex].number, chapter: close }

    const closeBook = books[bookIndex + step]
    return closeBook ? { book: closeBook.number, chapter: step > 0 ? "first" : "last" } : null
}

// a request without an answer should not load forever
function inTime<T>(promise: T): Promise<Awaited<T>> {
    const timeout = wait(LOAD_TIMEOUT).then(() => {
        throw new Error("It took too long")
    })
    return Promise.race([promise, timeout])
}

// FROM THE SERVICE

type Item = { id: string; type?: string }

/** The Bible and the verses a scripture was made from. Null for everything else, and when its Bible is not on this computer. */
export function getScriptureSource(item: Item, show: Show | undefined = get(showsCache)[item.id], bibles: { [id: string]: BibleCategories } = get(scriptures)) {
    if ((item.type || "show") !== "show" || show?.reference?.type !== "scripture") return null

    const data: any = show.reference.data || {}
    const { collection, book, verses } = data
    if (!collection || !book || !Array.isArray(verses)) return null

    const tab = bibles[collection] ? collection : Object.keys(bibles).find((id) => bibles[id].id === collection)
    if (!tab) return null

    // older ones only have the first chapter
    const chapters: number[] = (data.chapters || [data.chapter]).map(Number)
    const chapterVerses: BookNumber[][] = Array.isArray(verses[0]) ? verses : [verses]
    return { tab: tab as string, reference: { book: book as BookNumber, chapters, verses: chapterVerses.slice(0, chapters.length) } }
}

let latestItem = 0

/**
 * Goes to the page of an item that was opened in the service: a scripture to the Bible page, everything else to the Present page.
 * The item has to be the open one already. Other pages than these two stay.
 */
export async function openItemPage(item: Item) {
    const request = ++latestItem
    // "Next" goes to each output in turn, and the second one must not take it as a step on the Bible page
    await Promise.resolve()
    // the show has to be loaded to know what it was made from
    if ((item.type || "show") === "show" && !get(showsCache)[item.id]) await loadShows([item.id])
    // something else was opened meanwhile
    if (request !== latestItem || get(activeShow)?.id !== item.id) return

    const page = get(activePage)
    if (page !== "show" && page !== "bible") return

    const source = getScriptureSource(item)
    if (!source) {
        if (page === "bible") activePage.set("show")
        return
    }

    if (source.tab !== get(drawerTabsData).scripture?.activeSubTab) setDrawerTabData("scripture", source.tab)
    openBiblePage({ reference: source.reference })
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

/** Adds each of these to the open service as its own item, in this order. The selection and the page stay. Returns how many were added. */
export async function addPlacesToService(list: VerseRef[][]) {
    const references = list.map(toReference).filter((a): a is ScriptureReference => !!a)
    if (isAdding || !references.length) return 0
    if (!get(canAddToService)) {
        newToast("bible.no_service")
        return 0
    }

    isAdding = true
    const serviceId = get(openService)?.id
    let added = 0
    try {
        for (const reference of references) {
            // the rest does not belong in another service that was opened meanwhile
            if (get(openService)?.id !== serviceId) break

            // the verses are read before the first wait, so what is selected meanwhile is not lost
            const selection = get(activeScripture)
            activeScripture.set({ id: get(openBibleId), reference })
            const adding = createScriptureShow()
            activeScripture.set(selection)

            if (await adding) added++
        }
    } catch (err) {
        console.error("Could not add the verses:", err)
    }
    isAdding = false

    if (added < references.length) newToast("bible.not_added")
    return added
}
