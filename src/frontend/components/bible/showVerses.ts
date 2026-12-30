import { get } from "svelte/store"
import type { Outputs } from "../../../types/Output"
import type { Item, OutSlide } from "../../../types/Show"
import { activeScripture, drawerTabsData, outLocked, outputs, scriptures, styles } from "../../stores"
import { wait } from "../../utils/common"
import { type BookInstance, getScriptureSlidesNew, loadJsonBible, playScripture } from "../drawer/bible/scripture"
import { getActiveOutputs, getAllActiveOutputs, getCurrentStyle, getOutputResolution, percentageStylePos, setTemplateStyle } from "../helpers/output"
import { fitsOnScreen, isTextBox, loadFonts, SIZE_STEP, SMALLEST_LETTERS } from "./fitVerses"
import { type BookVerses, fromReference, getNextVerse, getPreviousVerse, type LiveVerses, type ScriptureReference, splitVerses, toReference, type VerseRef } from "./verseList"

const STAGE_COUNT = 3 // slides before and after, for the stage
const STAGE_TIMEOUT = 2000

/** The verses on the screen, null if there are none from the Bible page. */
export function getLiveVerses(allOutputs: Outputs): LiveVerses | null {
    const slides = getActiveOutputs(allOutputs, true, true, true).map((id) => allOutputs[id]?.out?.slide)
    return slides.find((slide) => slide?.id === "temp" && slide.scripture)?.scripture || null
}

/** Shows these verses of the open Bible, on more screens if they do not fit on one. Returns if they were shown. */
export function showVerses(refs: VerseRef[]) {
    return run((isStale) => showSelection(refs, isStale), true)
}

/** Shows another screen of the verses that are on the screen now. */
export function showScreen(index: number) {
    return run(async (isStale) => {
        const live = getLiveVerses(get(outputs))
        return live?.screens[index] ? showLive({ ...live, index }, isStale) : false
    }, true)
}

/** Shows the verses that are on the screen the way they look now, without a transition. It does not replace a choice or step of the user. */
export function showVersesInPlace(hasNewBackground = false) {
    return run(async (isStale) => {
        const live = getLiveVerses(get(outputs))
        return live ? showLive(live, isStale, hasNewBackground ? "background" : "look") : false
    })
}

let hasStepped = false

/** Next or Back: another screen, or else the verse after or before all of them. Next shows the selected verses if there are none on the screen. */
export function stepVerses(next: boolean) {
    // each output asks for the same step, right after each other
    if (hasStepped) return Promise.resolve(false)
    hasStepped = true
    queueMicrotask(() => (hasStepped = false))

    return run(async (isStale) => {
        const live = getLiveVerses(get(outputs))
        if (!live) return next ? showSelection(fromReference(get(activeScripture).reference), isStale) : false

        const index = live.index + (next ? 1 : -1)
        if (live.screens[index]) return showLive({ ...live, index }, isStale)

        const [verse] = await getCloseVerses(live.bible, getEdge(live, next), 1, next)
        return verse ? showLive({ bible: live.bible, screens: [[verse]], index: 0 }, isStale) : false
    })
}

/** For other programs: only moves on from verses that are on the screen. */
export function stepLiveVerses(next: boolean) {
    return getLiveVerses(get(outputs)) ? stepVerses(next) : Promise.resolve(false)
}

// ONE AT A TIME

let latest = 0
let queue: Promise<boolean> = Promise.resolve(false)

// steps wait for each other, so none is lost. A choice of the user does not wait, and what was still loading is not shown anymore.
function run(show: (isStale: () => boolean) => Promise<boolean>, isChoice = false): Promise<boolean> {
    if (get(outLocked)) return Promise.resolve(false)

    if (isChoice) {
        latest++
        queue = Promise.resolve(false)
    }
    const id = latest

    queue = queue.then(async () => {
        const getLive = () => JSON.stringify(getLiveVerses(get(outputs)))
        const before = getLive()
        // it can be locked, cleared or replaced while the verses are loading
        const isStale = () => id !== latest || get(outLocked) || getLive() !== before
        if (isStale()) return false

        try {
            return await show(isStale)
        } catch (err) {
            console.error("Could not show the verses:", err)
            return false
        }
    })
    return queue
}

// SHOW

async function showSelection(refs: VerseRef[], isStale: () => boolean) {
    const bible = get(drawerTabsData).scripture?.activeSubTab || ""
    const verses = await getExistingVerses(bible, refs)
    if (!verses.length) return false

    await loadFonts()
    const screens = await splitVerses(verses, async (screen) => {
        if (isStale()) return true // it will not be shown
        if (screen.some((ref) => String(ref.book) !== String(screen[0].book))) return false
        return fits(bible, screen)
    })
    return showLive({ bible, screens, index: 0 }, isStale)
}

async function showLive(scripture: LiveVerses, isStale: () => boolean, again?: "look" | "background") {
    const { bible, screens, index } = scripture
    const [reference, previous, next] = await Promise.all([getReference(bible, screens[index]), getStageReferences(scripture, false), getStageReferences(scripture, true), loadFonts()])
    if (!reference || isStale()) return false

    return playScripture({ reference, scripture, previous, next, prepare: shrinkLetters, isStale, ...(again && { again }) })
}

// FIT

async function fits(bible: string, screen: VerseRef[]) {
    const reference = await getReference(bible, screen)
    if (!reference) return true

    const { slides, slideDynamicValues } = await getScriptureSlidesNew({ selectedChapters: reference.chapters, selectedVerses: reference.verses, source: { bible, reference } }, true)
    const translations = get(scriptures)[bible]?.collection?.versions?.length || 1
    const slide: OutSlide = { id: "temp", tempItems: slides[0] || [], translations, customDynamicValues: slideDynamicValues[0], scripture: { bible, screens: [screen], index: 0 } }

    // the template can be another one on each output
    return getActiveStyles().every(({ id, style, toOutput }) => fitsOnScreen(getVerseBoxes(setTemplateStyle(slide, style, slide.tempItems, id)).map(toOutput), SMALLEST_LETTERS, SIZE_STEP))
}

// a long name of the Bible should not split the verses
function getVerseBoxes(items: Item[]) {
    const verseBoxes = items.filter((item) => item.lines?.some((line) => line.text?.some((text) => text.sourceDynamicKey?.includes("_text:"))))
    return verseBoxes.length ? verseBoxes : items.filter(isTextBox)
}

function shrinkLetters(slide: OutSlide) {
    const activeStyles = getActiveStyles()
    slide.tempItems?.forEach((item) => {
        if (!isTextBox(item) || (item.textFit || "none") !== "none") return
        const isTooLong = activeStyles.some(({ style, toOutput }) => !fitsOnScreen([toOutput(item)], (style.aspectRatio?.fontSizeRatio ?? 100) / 100))
        if (isTooLong) item.textFit = "shrinkToFit"
    })
}

function getActiveStyles() {
    return getAllActiveOutputs().map((output) => {
        const resolution = getOutputResolution(output.id, get(outputs), true)
        const toOutput = (item: Item): Item => ({ ...item, style: percentageStylePos(item.style, resolution) })
        return { id: output.id, style: getCurrentStyle(get(styles), output.style), toOutput }
    })
}

// STAGE

function getEdge({ screens }: LiveVerses, next: boolean) {
    const verses = screens.flat()
    return next ? verses[verses.length - 1] : verses[0]
}

// the closest one first
async function getStageReferences(scripture: LiveVerses, next: boolean) {
    const { bible, screens, index } = scripture
    const closest = (next ? screens.slice(index + 1) : screens.slice(0, index).reverse()).slice(0, STAGE_COUNT)

    // the screen should not wait for a slow connection because of the stage
    const loading = getCloseVerses(bible, getEdge(scripture, next), STAGE_COUNT - closest.length, next).catch(() => [])
    const verses = await Promise.race([loading, wait(STAGE_TIMEOUT).then(() => [] as VerseRef[])])

    const references = await Promise.all([...closest, ...verses.map((verse) => [verse])].map((refs) => getReference(bible, refs).catch(() => null)))
    return references.filter((reference): reference is ScriptureReference => !!reference)
}

// THE BIBLE

// the first one decides in a collection
function loadBible(id: string) {
    return loadJsonBible(get(scriptures)[id]?.collection?.versions?.[0] || id)
}

// an unknown book or chapter would give the first one
async function loadChapter(book: BookInstance, chapter: number) {
    if (!book.data.chapters.some((a) => Number(a.number) === chapter)) return []
    return (await book.getChapter(chapter)).data.verses
}

async function loadBook(id: string, number: number | string) {
    const bible = await loadBible(id)
    const book = await bible?.getBook(number)
    return bible && book && book.index >= 0 ? { bible, book } : null
}

async function getExistingVerses(id: string, refs: VerseRef[]) {
    const verses: VerseRef[] = []
    for (const number of new Set(refs.map((ref) => ref.book))) {
        const loaded = await loadBook(id, number)
        if (!loaded) continue

        const inBook = toReference(refs.filter((ref) => ref.book === number))!
        for (let i = 0; i < inBook.chapters.length; i++) {
            const chapter = Number(inBook.chapters[i])
            const chapterVerses = await loadChapter(loaded.book, chapter)
            inBook.verses[i].forEach((verse) => {
                // some Bibles have two verses in one
                const match = chapterVerses.find((a) => Number(verse) >= Number(a.number) && Number(verse) <= Number(a.endNumber || a.number))
                if (match) verses.push({ book: number, chapter, verse: Number(match.number) })
            })
        }
    }
    return verses
}

async function getReference(id: string, refs: VerseRef[]): Promise<ScriptureReference | null> {
    const reference = toReference(refs)
    if (!reference) return null
    const loaded = await loadBook(id, reference.book)
    if (!loaded) return null

    const verses = await Promise.all(
        reference.chapters.map(async (chapter, i) => {
            const chapterVerses = await loadChapter(loaded.book, Number(chapter))
            return reference.verses[i].map((verse) => {
                const endNumber = chapterVerses.find((a) => Number(a.number) === Number(verse))?.endNumber
                return endNumber ? `${verse}-${endNumber}` : verse
            })
        })
    )
    return { ...reference, verses }
}

async function getCloseVerses(id: string, ref: VerseRef, count: number, next: boolean) {
    const verses: VerseRef[] = []
    let current: VerseRef | null = ref
    while (verses.length < count) {
        const books = await loadAround(id, current, next)
        current = next ? getNextVerse(current, books) : getPreviousVerse(current, books)
        if (!current) break
        verses.push(current)
    }
    return verses
}

// only what is needed for one step, because a Bible from the internet loads one chapter at a time
async function loadAround(id: string, ref: VerseRef, next: boolean): Promise<BookVerses[]> {
    const loaded = await loadBook(id, ref.book)
    if (!loaded) return []

    const { bible, book } = loaded
    const step = next ? 1 : -1
    const own = await getChapterVerses(book, ref.chapter)
    const inOrder = <T>(list: T[]) => (next ? list : list.reverse())

    const isAtEnd = !own.verses.some((verse) => (next ? verse > ref.verse : verse < ref.verse))
    if (!isAtEnd) return [{ book: ref.book, chapters: [own] }]

    const position = book.data.chapters.findIndex((a) => Number(a.number) === ref.chapter)
    const close = await findChapter(book, position + step, step)
    if (close) return [{ book: ref.book, chapters: inOrder([own, close]) }]

    const ownBook = { book: ref.book, chapters: [own] }
    for (let i = book.index + step; bible.data.books[i]; i += step) {
        const closeBook = await bible.getBook(bible.data.books[i].number)
        const chapter = await findChapter(closeBook, next ? 0 : closeBook.data.chapters.length - 1, step)
        if (chapter) return inOrder([ownBook, { book: closeBook.number, chapters: [chapter] }])
    }
    return [ownBook]
}

async function findChapter(book: BookInstance, position: number, step: number) {
    for (let i = position; book.data.chapters[i]; i += step) {
        const chapter = await getChapterVerses(book, Number(book.data.chapters[i].number))
        if (chapter.verses.length) return chapter
    }
    return null
}

async function getChapterVerses(book: BookInstance, chapter: number) {
    return { chapter, verses: (await loadChapter(book, chapter)).map((verse) => Number(verse.number)) }
}
