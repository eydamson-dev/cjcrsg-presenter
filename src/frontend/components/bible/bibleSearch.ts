import { getDefaultBooks } from "json-bible/lib/defaults"
import type { BibleInstance } from "../drawer/bible/scripture"
import type { Place as AiPlace } from "./chat/askBible"
import { formatVerses, type VerseRef } from "./verseList"

/** "otherNames" are the ones in English and in other Bibles, so "John" is also found when the open Bible says "Juan". */
export type SearchBook = { number: number | string; names: string[]; otherNames?: string[]; abbreviations?: string[] }

/** A whole chapter has no verse. "toChapter" is the end of a range like "1:1-2:10". */
export type PlacePart = { chapter: number; verse?: number; toVerse?: number; toChapter?: number }
export type Place = { book: string; parts: PlacePart[] }

export type Found = { refs: VerseRef[]; name: string; text: string }
/** "place" is the one it was made from. */
export type FoundPlace = Found & { place: AiPlace }
export type SearchGroup = { type: "verses" | "books" | "words"; results: Found[]; total: number; isMore?: boolean }
export type SearchAnswer = {
    groups: SearchGroup[]
    /** a chapter or verse that was asked for, and is not in the book */
    missing?: { type: "chapter" | "verse"; name: string; number: number }
    /** the words could not be looked for */
    failed?: boolean
}

export type SearchOptions = {
    /** own book names, in the order of the books */
    names?: string[]
    /** what each book is called in English and in other Bibles, in the order of the books */
    otherNames?: string[][]
    divider?: string
    /** the book for a place without one, like "3:16" */
    openBook?: number | string | null
    /** a Bible from the internet loads each chapter on its own */
    isOnline?: boolean
}

const MAX_SHOWN = 50
const MAX_MATCHES = 10000
const MAX_ONLINE_BOOKS = 5
const MAX_PREVIEW_VERSES = 10
const MIN_WORDS_LENGTH = 3

// not the beginning of the name, so they are not found by it
const COMMON_ABBREVIATIONS: { [key: number]: string[] } = {
    1: ["gn"],
    5: ["dt"],
    40: ["mt"],
    41: ["mk", "mr"],
    42: ["lk"],
    43: ["jn"],
    50: ["php", "phl"],
    57: ["phm", "phlm"],
    59: ["jas", "jm"],
    66: ["rv"]
}

// TEXT

export const normalize = (text: string) =>
    text
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .replace(/\p{Pd}/gu, " ")
        .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
        .replace(/\s+/g, " ")
        .trim()

/** The words of a verse, without notes, headings and markers. */
export function toPlainText(text: unknown) {
    return String(text ?? "")
        .replace(/\*\{.*?\}\*/g, "")
        .replace(/<h4[^>]*>.*?<\/h4>/g, "")
        .replace(/#[^#]*#/g, "")
        .replace(/!\{|\}!/g, "")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/[*¶]/g, "")
        .replace(/\s+/g, " ")
        .trim()
}

// BOOKS

// "1 John", "1. Mose" and "1st John" have the number 1
function splitName(name: string) {
    const [, number = "", rest] = name.trim().match(/^(?:([1-5])(?:st|nd|rd|th)?\.?\s*(?=\p{L}))?(.*)$/iu)!
    return { number, rest: normalize(rest).replace(/ /g, "") }
}

// two letters that are swapped count as one mistake
function getDistance(a: string, b: string) {
    const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, i) => i)]
    for (let i = 1; i <= a.length; i++) {
        rows[i] = [i]
        for (let j = 1; j <= b.length; j++) {
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
        }
    }
    return rows[a.length][b.length]
}

function getMistakes(typed: string, name: string, hasChapter: boolean) {
    const length = typed.length
    // short words are too close to many names, when there is no chapter to show that a book is meant
    let allowed = length < 3 ? 0 : hasChapter ? (length < 4 ? 1 : 2) : length < 4 ? 0 : length < 7 ? 1 : 2
    // the first letter is rarely wrong, but it can be swapped with the second
    if (!allowed || (name[0] !== typed[0] && name[0] !== typed[1])) return 0

    if (name.length < length) allowed = 1
    if (name.length < length - 1) return 0

    // also only the start of the name, while it is being typed
    const distance = Math.min(...[name, name.slice(0, length), name.slice(0, length + 1)].map((a) => getDistance(typed, a)))
    return distance <= allowed ? distance : 0
}

/**
 * The books with a name that begins with the text, then the ones that are close to it. The best one first.
 * A book with a number is also found without it. "hasChapter" allows more mistakes.
 */
export function findBooks<T extends SearchBook>(books: T[], text: string, hasChapter = false) {
    const typed = splitName(text)
    if (!typed.rest) return []

    const scored = books.map((book) => {
        const getScore = (name: string) => {
            const own = splitName(name)
            if (typed.number && own.number !== typed.number) return Infinity

            if (own.rest === typed.rest) return 0
            if (own.rest.startsWith(typed.rest)) return 1
            const mistakes = getMistakes(typed.rest, own.rest, hasChapter)
            return mistakes ? 1 + mistakes : Infinity
        }
        // the name in the open Bible comes first, when both fit as well
        const scores = [...book.names.map(getScore), ...(book.otherNames || []).map((name) => getScore(name) + 0.2)]
        const isAbbreviation = (book.abbreviations || []).some((a) => {
            const own = splitName(a)
            return own.number === typed.number && own.rest === typed.rest
        })

        let score = isAbbreviation ? 0 : Math.min(...scores)
        // "John" before "1 John"
        if (!typed.number && splitName(book.names[0]).number) score += 0.5
        return { book, score }
    })

    // no guessing when a whole name was typed
    const isExact = scored.some((a) => a.score < 1)
    return scored
        .filter((a) => a.score < (isExact ? 2 : Infinity))
        .sort((a, b) => a.score - b.score)
        .map((a) => a.book)
}

// PLACE

/** "John 3", "John 3 16", "John 3:16-20", "John 3:7,14,16", "1:1-2:10". Null if the text is not a place. */
export function parsePlace(text: string): Place | null {
    const value = text
        .trim()
        .replace(/\p{Pd}/gu, "-")
        .replace(/(\d)\s*[.:](?=\s*\d)/g, "$1:")
        .replace(/\s+/g, " ")
    const match = value.match(/^((?:[1-5](?:st|nd|rd|th)?\.?\s*)?(?=\p{L})[^\d:]+)?(\d.*)$/iu)
    if (!match) return null

    const book = (match[1] || "").trim()
    // a number alone is not a place
    if (!book && !match[2].includes(":")) return null

    const parts: PlacePart[] = []
    for (const segment of match[2].split(";")) {
        // it can still be typed: "3:" or "3:16-"
        const typed = segment.replace(/[\s:,+-]+$/, "").trim()
        if (!typed) continue

        const chapterMatch = typed.match(/^(\d+)(?:(?:\s*[:,]\s*| )(.+))?$/)
        if (!chapterMatch) return null

        const chapter = Number(chapterMatch[1])
        if (!chapterMatch[2]) {
            parts.push({ chapter })
            continue
        }

        for (const range of chapterMatch[2].split(/[,+]/)) {
            const verses = range.trim().match(/^(\d+)(?:\s*-\s*(?:(\d+):)?(\d+))?$/)
            if (!verses) return null

            const [, from, toChapter, to] = verses
            const part: PlacePart = { chapter, verse: Number(from) }
            if (to) part.toVerse = Number(to)
            if (toChapter && Number(toChapter) !== chapter) part.toChapter = Number(toChapter)
            // "20-16"
            if (!part.toChapter && part.toVerse !== undefined && part.toVerse < part.verse!) [part.verse, part.toVerse] = [part.toVerse, part.verse]
            parts.push(part)
        }
    }

    return parts.length ? { book, parts } : null
}

// SEARCH

type Book = SearchBook & { name: string; id: string }

function getBooks(bible: BibleInstance, names: string[]): Book[] {
    const data = bible.data.books
    const ids: string[] = data.length === 66 ? (bible as any).getDefaultBooks?.().ids || [] : []

    return data.map((book: any, i: number) => {
        const number = Number(book.number)
        const common = data.length === 66 ? [...(COMMON_ABBREVIATIONS[number] || [])] : []
        // "jo 3 16" is John for most people, not Joshua, Job or Joel. In Spanish it is not "Juan"
        if (number === 43 && /^jo/i.test(names[i] || book.name)) common.push("jo")
        return {
            number: book.number,
            id: String(book.id || ""),
            name: names[i] || book.name,
            names: [...new Set<string>([names[i] || book.name, book.name])],
            abbreviations: [book.abbreviation, ids[number - 1], ...common].filter(Boolean)
        }
    })
}

/** The verses of a chapter, null if the book does not have it. */
function createReader(bible: BibleInstance) {
    const books: { [key: string]: Promise<any> } = {}
    const chapters: { [key: string]: Promise<any> } = {}
    return async (number: number | string, chapter: number): Promise<any[] | null> => {
        const book = await (books[number] ??= Promise.resolve(bible.getBook(number)))
        if (!book.data.chapters.some((a: any) => Number(a.number) === chapter)) return null
        return (await (chapters[`${number}.${chapter}`] ??= Promise.resolve(book.getChapter(chapter)))).data.verses
    }
}

type Reader = ReturnType<typeof createReader>

async function findVerses(read: Reader, book: Book, parts: PlacePart[], divider: string): Promise<{ found?: Found; missing?: SearchAnswer["missing"] }> {
    const refs: VerseRef[] = []
    const texts = new Map<string, string>()
    const chapters: { chapter: number; verses: number[] }[] = []
    let missing: SearchAnswer["missing"]

    // a book with one chapter is written without it: "Jude 5"
    if (parts.length === 1 && parts[0].chapter > 1 && parts[0].verse === undefined && !(await read(book.number, 2))) {
        parts = [{ chapter: 1, verse: parts[0].chapter }]
    }

    for (const part of parts) {
        const last = part.toChapter ?? part.chapter
        for (let chapter = part.chapter; chapter <= last; chapter++) {
            const verses = await read(book.number, chapter)
            if (!verses) {
                if (chapter === part.chapter) missing ??= { type: "chapter", name: book.name, number: chapter }
                break
            }

            const from = chapter === part.chapter ? (part.verse ?? 1) : 1
            const to = chapter < last ? Infinity : (part.toVerse ?? (part.verse !== undefined && !part.toChapter ? part.verse : Infinity))
            // some Bibles have two verses in one
            const inRange = verses.filter((a) => Number(a.endNumber || a.number) >= from && Number(a.number) <= to)
            if (!inRange.length) missing ??= { type: "verse", name: `${book.name} ${chapter}`, number: from }

            inRange.forEach((a) => {
                refs.push({ book: book.number, chapter, verse: Number(a.number) })
                texts.set(`${chapter}:${a.number}`, toPlainText(a.text))
            })
            chapters.push({ chapter, verses: verses.map((a) => Number(a.number)) })
        }
    }

    if (!refs.length) return { missing }

    const unique = [...new Map(refs.map((ref) => [`${ref.chapter}:${ref.verse}`, ref])).entries()].sort(([, a], [, b]) => a.chapter - b.chapter || a.verse - b.verse)
    const sorted = unique.map(([, ref]) => ref)
    const text = unique
        .slice(0, MAX_PREVIEW_VERSES)
        .map(([key]) => texts.get(key))
        .join(" ")
    const name = `${book.name} ${sorted[0].chapter}${divider}${formatVerses(sorted, [{ book: book.number, chapters }], divider)}`
    return { found: { refs: sorted, name, text } }
}

// each with the first verse of the chapter
async function findChapters(read: Reader, books: Book[], chapter: number) {
    const found = await Promise.all(
        books.map(async (book): Promise<Found | null> => {
            const verses = await read(book.number, chapter)
            const first = verses?.[0]
            if (!first) return null
            return { refs: [{ book: book.number, chapter, verse: Number(first.number) }], name: `${book.name} ${chapter}`, text: toPlainText(first.text) }
        })
    )
    return found.filter((a): a is Found => !!a)
}

// the whole phrase if a verse has it, else with the last word still being typed, else all of the words
function filterMatches<T extends { text: string }>(matches: T[], text: string) {
    const phrase = normalize(text)
    const words = phrase.split(" ")
    const verses = matches.map((a) => ` ${normalize(a.text)} `)
    const having = (test: (verse: string) => boolean) => matches.filter((_, i) => test(verses[i]))

    for (const test of [(a: string) => a.includes(` ${phrase} `), (a: string) => a.includes(` ${phrase}`), (a: string) => words.every((word) => a.includes(` ${word}`))]) {
        const found = having(test)
        if (found.length) return found
    }
    // some languages have no spaces between words
    return matches
}

async function findWords(bible: BibleInstance, books: Book[], text: string, { divider = ":", isOnline }: SearchOptions): Promise<SearchGroup | null> {
    const limit = isOnline ? MAX_SHOWN : MAX_MATCHES
    const result = (await bible.textSearch(text, limit)) || []

    let matches = result.map((match) => ({ ...match, text: toPlainText(match.verse.text) }))
    // a search online has its own way of matching
    if (!isOnline) matches = filterMatches(matches, text)

    const results = matches.slice(0, MAX_SHOWN).flatMap((match): Found[] => {
        // online the book is found by its id
        const book = books.find((a) => a.id && String(match.id).startsWith(`${a.id}.`)) || books.find((a) => String(a.number) === String(match.book))
        if (!book) return []
        const chapter = Number(match.chapter)
        const verse = Number(match.verse.number)
        return [{ refs: [{ book: book.number, chapter, verse }], name: `${book.name} ${chapter}${divider}${verse}`, text: match.text }]
    })

    return results.length ? { type: "words", results, total: matches.length, isMore: result.length >= limit } : null
}

/** One search: a place with verses is one result, then books and chapters, or else the verses with the words. */
export async function searchBible(bible: BibleInstance, text: string, options: SearchOptions = {}): Promise<SearchAnswer> {
    const { names = [], otherNames = [], divider = ":", openBook, isOnline } = options
    const answer: SearchAnswer = { groups: [] }
    const value = text.trim()
    if (!value) return answer

    const books = getBooks(bible, names).map((book, i) => ({ ...book, otherNames: otherNames[i] }))
    const read = createReader(bible)
    const place = parsePlace(value)
    const hasVerses = !!place?.parts.some((a) => a.verse !== undefined)
    const matching = !place ? findBooks(books, value) : place.book ? findBooks(books, place.book, true) : books.filter((a) => String(a.number) === String(openBook))
    const addBooks = (results: Found[]) => {
        if (results.length) answer.groups.push({ type: "books", results, total: results.length })
    }
    const shown = isOnline ? matching.slice(0, MAX_ONLINE_BOOKS) : matching

    if (place && hasVerses) {
        // the next one if the best one does not have it
        for (const book of matching.slice(0, 3)) {
            const { found, missing } = await findVerses(read, book, place.parts, divider)
            if (found) return { groups: [{ type: "verses", results: [found], total: 1 }] }
            answer.missing ??= missing
        }
        // the chapter is there, so it can be opened
        if (answer.missing?.type === "verse") addBooks(await findChapters(read, matching.slice(0, 1), place.parts[0].chapter))
    } else if (place) {
        const results = await findChapters(read, shown, place.parts[0].chapter)
        addBooks(results)
        if (!results.length && matching.length) {
            // "Jude 5" is a verse
            const { found, missing } = await findVerses(read, matching[0], place.parts, divider)
            if (found) return { groups: [{ type: "verses", results: [found], total: 1 }] }
            answer.missing = missing
        }
    } else {
        addBooks(await findChapters(read, shown, 1))
    }

    // words can have numbers too, like "40 days"
    const isPlace = !!place && !!matching.length
    if (!isPlace && normalize(value).length >= MIN_WORDS_LENGTH) {
        try {
            const words = await findWords(bible, books, value, options)
            if (words) answer.groups.push(words)
        } catch (err) {
            console.error("Could not search the Bible:", err)
            answer.failed = true
        }
    }

    return answer
}

// PLACES OF THE AI

const { ids: BOOK_IDS, names: BOOK_NAMES } = getDefaultBooks()
const OTHER_NAMES: { [key: number]: string[] } = {
    19: ["Psalm"],
    21: ["Qoheleth"],
    22: ["Song of Songs", "Canticles", "Canticle of Canticles"],
    44: ["Acts of the Apostles"],
    66: ["Revelations", "Apocalypse"]
}

function toExactName(name: string) {
    const numbers: { [key: string]: string } = { first: "1", second: "2", third: "3", i: "1", ii: "2", iii: "3" }
    const own = splitName(name.trim().replace(/^(first|second|third|i{1,3})\s+/i, (_, number) => `${numbers[number.toLowerCase()]} `))
    return own.rest ? `${own.number} ${own.rest}` : ""
}

const ENGLISH_NAMES = new Map(BOOK_NAMES.flatMap((name, i) => [name, ...(OTHER_NAMES[i + 1] || [])].map((a): [string, number] => [toExactName(a), i + 1])))

/** Only the exact name: a book that does not exist should not become one that is close to it. */
function findBook(books: Book[], name: string) {
    const exact = toExactName(name)
    if (!exact) return undefined

    const number = ENGLISH_NAMES.get(exact)
    const byName = () => books.find((book) => book.names.some((a) => toExactName(a) === exact))
    if (!number) return byName()

    // the numbers are other ones in a Bible with more or fewer books, so what is known about a book goes first
    const getKnown = (book: Book) => BOOK_IDS.indexOf(book.id.toUpperCase() as any) + 1 || book.names.map((a) => ENGLISH_NAMES.get(toExactName(a))).find(Boolean)
    return books.find((book) => getKnown(book) === number) || books.find((book) => Number(book.number) === number && !getKnown(book)) || byName()
}

/**
 * The places that are in this Bible, in the same order, with its own words and book names. "text" is the verse that says it best.
 * Throws when a Bible from the internet can not be read, so that is not taken for "nothing found".
 */
export async function findPlaces(bible: BibleInstance, places: AiPlace[], { names = [], divider = ":" }: Pick<SearchOptions, "names" | "divider"> = {}): Promise<FoundPlace[]> {
    const books = getBooks(bible, names)
    const read = createReader(bible)

    const results = await Promise.all(
        places.map(async (place): Promise<FoundPlace | null> => {
            const book = findBook(books, place.book)
            if (!book) return null

            const { found } = await findVerses(read, book, [{ chapter: place.chapter, verse: place.from, toVerse: place.to }], divider)
            if (!found) return null
            const key = await findVerses(read, book, [{ chapter: place.chapter, verse: place.key }], divider)
            return { ...found, text: key.found?.text || found.text, place }
        })
    )

    const seen = new Set<string>()
    return results.filter((a): a is FoundPlace => {
        const id = JSON.stringify(a?.refs)
        if (!a || seen.has(id)) return false
        seen.add(id)
        return true
    })
}
