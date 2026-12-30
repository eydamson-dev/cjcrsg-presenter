// The book mode of the Bible search: a few letters, also with mistakes, find a book

import { get } from "svelte/store"
import { defaultBibleBookNames } from "../../converters/bebliaBible"
import { customScriptureBooks, scriptures, special } from "../../stores"
import { loadJsonBible } from "../drawer/bible/scripture"

type Book = { number: number | string; name: string }
/** The names a book is found by. The first one is its name in the open Bible. */
export type NamedBook = { names: string[] }
export type BookMatch = { index: number; name: string; also: string; score: number }

// only these are compared with each other, by the number of the book
const FULL_BIBLE = 66

const MAX_SHOWN = 8
const NO_MATCH = 99

// "Mga Taga-Filipos" is found by "filipos"
const FILLER_WORDS = /^(mga|taga|ang|of|ng)$/
// as "normalizeName" writes them
const SHORT_NAMES: { [key: string]: string } = { jn: "john", mt: "mathew", mk: "mark", lk: "luke" }

// MATCHING

/** Spellings that sound the same are written the same way, in Latin letters. Other letters stay. */
export const normalizeName = (text: string) =>
    text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/ph/g, "f")
        .replace(/ck|c|q/g, "k")
        .replace(/y/g, "i")
        .replace(/z/g, "s")
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
        .replace(/([a-z])\1+/g, "$1")
        .trim()

/** "1cor" is the number "1" and the letters "kor". */
function splitName(text: string): [string, string] {
    const match = normalizeName(text).match(/^([123])? ?(.*)$/)
    return [match?.[1] || "", match?.[2] || ""]
}

/** The number of typing mistakes between two words. Two swapped letters are one. */
function editDistance(a: string, b: string) {
    const d = [Array.from({ length: b.length + 1 }, (_, i) => i)]
    for (let i = 1; i <= a.length; i++) {
        d[i] = [i]
        for (let j = 1; j <= b.length; j++) {
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
        }
    }
    return d[a.length][b.length]
}

/** The first letter fits, and the others come in this order: "mrk" in "mark". */
function hasLettersInOrder(letters: string, word: string) {
    if (letters[0] !== word[0]) return false
    let found = 0
    for (const letter of word) if (letter === letters[found]) found++
    return found === letters.length
}

/** How well the typed words fit a name. Lower is better. */
export function scoreName(name: string, typed: string): number {
    const [typedNumber, wanted] = splitName(typed)
    const [number, rest] = splitName(name)
    if (typedNumber && typedNumber !== number) return NO_MATCH
    if (!wanted) return typedNumber ? 3 : NO_MATCH

    const words = rest.split(" ")
    const core = words.filter((a) => !FILLER_WORDS.test(a)).join(" ")
    // without a number "John" comes before "1 John"
    const add = !typedNumber && number ? 0.5 : 0

    if (SHORT_NAMES[wanted] === rest || core === wanted || rest === wanted) return add
    if (core.startsWith(wanted) || rest.startsWith(wanted)) return 1 + add
    if (wanted.split(" ").every((a) => words.some((b) => b.startsWith(a)))) return 2 + add

    if (wanted.length > 2) {
        const allowed = wanted.length < 5 ? 1 : 2
        const whole = editDistance(wanted, core)
        if (whole <= allowed && Math.abs(core.length - wanted.length) < 2) return 2.4 + whole + add

        const start = Math.min(...[-1, 0, 1].map((a) => editDistance(wanted, core.slice(0, wanted.length + a))))
        if (start <= allowed && (core[0] === wanted[0] || core[1] === wanted[0] || core[0] === wanted[1])) return 3 + start + add
    }

    if (wanted.length > 1 && wanted.length < 5 && hasLettersInOrder(wanted, core)) return 6 + add
    return NO_MATCH
}

/** "john 3 16" is the book "john", and "3 16" for the search. */
export function splitNumbers(value: string) {
    const match = value.match(/^\s*([123]?\s*[^\d]*?)\s*(\d[\d\s:,.-]*)?$/)
    return { text: (match ? match[1] : value).trim(), numbers: match?.[2]?.trim() || "" }
}

/** The best books for these letters. "also" is another name of the book, when that one fits better. */
export function findBookNames(books: NamedBook[], text: string): BookMatch[] {
    let found = books
        .map(({ names }, index) => {
            const own = scoreName(names[0], text)
            let score = own
            let also = ""
            names.slice(1).forEach((name) => {
                // the own name comes first, when both fit as well
                const other = scoreName(name, text) + 0.2
                if (other < score) {
                    score = other
                    also = name
                }
            })
            return { index, name: names[0], also, score }
        })
        .filter((a) => a.score < 90)
        .sort((a, b) => a.score - b.score || a.index - b.index)

    // the far ones only when nothing is close
    if (found[0]?.score < 3) found = found.filter((a) => a.score < 3.6)
    return found.slice(0, MAX_SHOWN)
}

/** The name in parts, to mark the letters that were typed. */
export function markLetters(name: string, typed: string) {
    const words = typed
        .toLowerCase()
        .split(/[^\p{L}\p{M}\p{N}]+/u)
        .filter(Boolean)

    return name
        .split(/([ -])/)
        .flatMap((part) => {
            const word = words.find((a) => part.toLowerCase().startsWith(a))
            if (!word) return [{ text: part, isMatch: false }]
            return [
                { text: part.slice(0, word.length), isMatch: true },
                { text: part.slice(word.length), isMatch: false }
            ]
        })
        .filter((a) => a.text)
}

/** The arrow keys in a grid that is filled from top to bottom. "sizes" are the books of each group. */
export function moveInGrid(index: number, key: string, sizes: number[], columns: number) {
    const total = sizes.reduce((sum, size) => sum + size, 0)
    if (key === "ArrowUp") return Math.max(0, index - 1)
    if (key === "ArrowDown") return Math.min(total - 1, index + 1)

    let start = 0
    let group = 0
    while (group < sizes.length - 1 && index >= start + sizes[group]) start += sizes[group++]

    const size = sizes[group]
    const rows = Math.ceil(size / columns)
    const position = index - start

    if (key === "ArrowLeft") return position >= rows ? index - rows : index
    if (position + rows < size) return index + rows
    // the last column can be shorter
    return (Math.floor(position / rows) + 1) * rows < size ? start + size - 1 : index
}

// NAMES

/** The names of each book: in the open Bible, in English, and in the other Bibles. */
export function listBooks(books: Book[], custom: string[] | undefined, kept: { [id: string]: string[] } | undefined, openId: string, bibles: { [id: string]: unknown }): NamedBook[] {
    const isFull = books.length === FULL_BIBLE
    // not the ones that were removed
    const others = Object.entries(kept || {}).filter(([id]) => id !== openId && bibles[id])

    return books.map((book, i) => {
        const own = custom?.[i] || book.name
        const number = Number(book.number)
        const more: string[] = isFull ? [defaultBibleBookNames[number], ...others.map(([, names]) => names[number - 1])] : []
        return { names: [...new Set([own, ...more.filter(Boolean)])] }
    })
}

/** Keeps the names of a Bible, so its books are found by them when another Bible is open. */
export function rememberBookNames(id: string, books: Book[], custom?: string[]) {
    if (!id || books.length !== FULL_BIBLE) return

    const names: string[] = Array(FULL_BIBLE).fill("")
    books.forEach((book, i) => {
        const number = Number(book.number)
        if (number >= 1 && number <= FULL_BIBLE) names[number - 1] = custom?.[i] || book.name || ""
    })
    if (names.some((a) => !a)) return
    if (JSON.stringify(get(special).bibleBookNames?.[id]) === JSON.stringify(names)) return

    special.update((a) => ({ ...a, bibleBookNames: { ...a.bibleBookNames, [id]: names } }))
}

let areOthersLoaded = false

/** Reads the names of the other Bibles on this computer, once. Bibles from the internet are not asked. */
export async function loadOtherBookNames() {
    if (areOthersLoaded) return
    areOthersLoaded = true

    for (const [id, bible] of Object.entries(get(scriptures))) {
        if (bible.api || bible.collection || get(special).bibleBookNames?.[id]) continue

        try {
            const loaded = await loadJsonBible(id)
            if (loaded) rememberBookNames(id, loaded.data.books, get(customScriptureBooks)[id])
        } catch (err) {
            console.error("Could not read the book names:", id, err)
        }
    }
}

// the books of the Bible everyone knows, in their order
const CHAPTERS = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22]

/** As the Bible has them, or else the usual number. That is for a Bible from the internet, which does not tell. */
export function getChapterCount(counted: number[], index: number, bookCount: number) {
    return counted[index] || (bookCount === CHAPTERS.length ? CHAPTERS[index] : 0)
}
