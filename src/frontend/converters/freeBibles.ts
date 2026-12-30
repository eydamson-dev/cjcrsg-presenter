import { get, writable } from "svelte/store"
import { formatToFileName } from "../components/helpers/show"
import { scriptures, scripturesCache } from "../stores"
import { newToast } from "../utils/common"
import { translateText } from "../utils/language"
import { setActiveScripture } from "./bible"

export type FreeBible = {
    id: string
    name: string
    maker: string
    copyright: string
}

const SEARCH_WORDS = ["tagalog", "filipino", "pilipino"]
const DOWNLOAD_TIMEOUT = 60000

export const FREE_BIBLES: FreeBible[] = [
    {
        id: "tgl_bib",
        name: "Ang Salita ng Diyos",
        maker: "Biblica, Inc.",
        copyright: "Ang Salita ng Diyos, Biblica, Inc. CC BY-SA 4.0"
    },
    {
        id: "tgl_ulb",
        name: "Banal na Bibliya",
        maker: "eBible.org",
        copyright: "Tagalog Unlocked Literal Bible, eBible.org. CC BY-SA 4.0"
    },
    {
        id: "tgl_wp",
        name: "Ang Dating Biblia",
        maker: "1905",
        copyright: "Ang Dating Biblia (1905). Public domain"
    }
]

const getWords = (search: string) => search.toLowerCase().split(" ").filter(Boolean)
const fits = (words: string[], fields: (string | undefined)[]) => words.some((word) => fields.some((field) => field?.toLowerCase().includes(word)))

export function filterBibles<T extends { name: string; nameLocal?: string; language?: string }>(bibles: T[], search: string): T[] {
    if (search.trim().length < 2) return bibles
    const words = getWords(search)
    return bibles.filter((a) => fits(words, [a.name, a.nameLocal, a.language]))
}

/** Without a search they are only listed on a computer in Filipino. */
export function findFreeBibles(search: string, computerLanguage: string): FreeBible[] {
    if (search.trim().length < 2) return /^(fil|tl)\b/i.test(computerLanguage) ? FREE_BIBLES : []
    // single letters are in every name
    const words = getWords(search).filter((a) => a.length > 1)
    return FREE_BIBLES.filter((a) => fits(words, [a.name, ...SEARCH_WORDS]))
}

// DOWNLOAD

const getId = (bible: FreeBible) => `free_${bible.id}`
export const isFreeBibleAdded = (bible: FreeBible, list: { [key: string]: any }) => Object.values(list).some((a) => a.id === getId(bible))

/** Kept outside the popup, so a download goes on and can't be started twice when it is closed and opened again. */
export const downloadingBibles = writable<string[]>([])

export async function toggleFreeBible(bible: FreeBible) {
    if (get(downloadingBibles).includes(bible.id)) return

    if (isFreeBibleAdded(bible, get(scriptures))) {
        scriptures.update((a) => {
            Object.keys(a).forEach((key) => {
                if (a[key].id === getId(bible)) delete a[key]
            })
            return a
        })
        return
    }

    downloadingBibles.update((a) => [...a, bible.id])
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT)

    try {
        const response = await fetch(`https://bible.helloao.org/api/${bible.id}/complete.json`, { signal: controller.signal })
        if (!response.ok) throw new Error(`The answer was ${response.status}`)
        const name = saveBible(bible, convertFreeBible(await response.json(), bible))
        newToast(translateText("scripture.added", null, [name]))
    } catch (err) {
        console.error("Could not download the Bible:", bible.id, err)
        newToast("error.download_failed")
    } finally {
        clearTimeout(timeout)
        downloadingBibles.update((a) => a.filter((id) => id !== bible.id))
    }
}

function saveBible(bible: FreeBible, content: ReturnType<typeof convertFreeBible>) {
    const id = getId(bible)

    // the file is named after the Bible, so it must not take the name of another one
    const taken = Object.values(get(scriptures)).map((a: any) => String(a.name).toLowerCase())
    const baseName = formatToFileName(bible.name)
    let name = baseName
    for (let i = 2; taken.includes(name.toLowerCase()); i++) name = `${baseName} (${i})`

    scripturesCache.update((a) => {
        a[id] = { ...content, name } as any
        return a
    })
    scriptures.update((a) => {
        a[id] = { name, id }
        return a
    })
    setActiveScripture(id)

    return name
}

// CONVERT

export function convertFreeBible(data: any, bible: FreeBible) {
    const books = [...(data?.books || [])]
        .sort((a: any, b: any) => a.order - b.order)
        .map((book: any) => ({
            number: Number(book.order),
            name: String(book.name),
            chapters: (book.chapters || []).map(({ chapter }: any) => ({
                number: Number(chapter.number),
                verses: (chapter.content || [])
                    .filter((a: any) => a.type === "verse")
                    .map((verse: any) => ({
                        number: Number(verse.number),
                        text: getVerseText(verse.content || [])
                    }))
                    .filter((a: { text: string }) => a.text)
            }))
        }))

    if (books.length !== 66 || books.some((a) => !a.chapters.some((c: any) => c.verses.length))) throw new Error("The Bible is not complete")

    return {
        name: bible.name,
        metadata: { language: "tgl", copyright: bible.copyright },
        books
    }
}

// footnotes and headings are left out
function getVerseText(parts: any[]) {
    let text = ""
    parts.forEach((part) => {
        const value = String(typeof part === "string" ? part : (part?.text ?? "")).trim()
        if (!value) return

        // no space where a footnote split a sentence before its punctuation
        const isJoined = !text || /^[,.;:!?)\]”’]/.test(value) || /[([“‘]$/.test(text)
        text += (isJoined ? "" : " ") + value
    })
    return text.replace(/\s+/g, " ")
}
