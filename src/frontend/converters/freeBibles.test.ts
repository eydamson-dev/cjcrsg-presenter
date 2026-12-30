import { get } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return Object.fromEntries(["activePopup", "alertMessage", "drawerTabsData", "scriptures", "scripturesCache"].map((id) => [id, writable({})]))
})
vi.mock("../utils/common", () => ({ newToast: mocks.toast }))
vi.mock("../utils/language", () => ({
    translateText: (text: string, _: any, values: string[] = []) => (text === "scripture.added" ? `${values[0]} was added` : text)
}))
vi.mock("../components/helpers/show", () => ({
    formatToFileName: (name: string) => name
}))
vi.mock("./bebliaBible", () => ({ convertBebliaBible: vi.fn() }))
vi.mock("./opensong", () => ({ convertOpenSongBible: vi.fn() }))
vi.mock("./osisBible", () => ({ convertOSISBible: vi.fn() }))
vi.mock("./zefaniaBible", () => ({
    convertZefaniaBible: () => {
        throw new Error("broken")
    }
}))

import * as stores from "../stores"
import { importBibles } from "./bible"
import { convertFreeBible, downloadingBibles, filterBibles, findFreeBibles, FREE_BIBLES, toggleFreeBible } from "./freeBibles"

const { alertMessage, scriptures, scripturesCache } = stores as any
const bible = FREE_BIBLES[0]

// made-up words, with each kind of part
const content = [
    { type: "heading", content: ["A made-up heading"] },
    {
        type: "verse",
        number: 1,
        content: ["First the lamp", { noteId: 1 }, ", then", { text: "the door.", poem: 1 }, { lineBreak: true }, { heading: "Left out" }, { text: "The end.", poem: 2 }]
    },
    { type: "line_break" }
]
const answer = (count = 66) => ({
    books: Array.from({ length: count }, (_, i) => ({
        order: i + 1,
        name: `Aklat ${i + 1}`,
        chapters: [{ chapter: { number: 1, content } }]
    }))
})

beforeEach(() => {
    scriptures.set({})
    scripturesCache.set({})
    mocks.toast.mockClear()
})
afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

describe("a downloaded Bible", () => {
    it("is turned into the app's own form", () => {
        const result = convertFreeBible(answer(), bible)
        expect(result.metadata).toEqual({
            language: "tgl",
            copyright: bible.copyright
        })
        expect(result.books).toHaveLength(66)
        expect(result.books[0]).toEqual({
            number: 1,
            name: "Aklat 1",
            chapters: [
                {
                    number: 1,
                    verses: [{ number: 1, text: "First the lamp, then the door. The end." }]
                }
            ]
        })
    })

    it("fails without all 66 books", () => {
        expect(() => convertFreeBible(answer(65), bible)).toThrow()
    })

    it("is saved once, under a name that is not taken", async () => {
        const fetch = vi.fn(async () => ({ ok: true, json: async () => answer() }))
        vi.stubGlobal("fetch", fetch)
        scriptures.set({ mine: { name: bible.name, id: "mine" } })

        await Promise.all([toggleFreeBible(bible), toggleFreeBible(bible)])

        expect(fetch).toHaveBeenCalledTimes(1)
        const name = `${bible.name} (2)`
        expect(get<any>(scriptures)["free_tgl_bib"]).toEqual({
            name,
            id: "free_tgl_bib"
        })
        expect(get<any>(scripturesCache)["free_tgl_bib"].name).toBe(name)
        expect(mocks.toast).toHaveBeenCalledWith(`${name} was added`)

        await toggleFreeBible(bible)
        expect(Object.keys(get<any>(scriptures))).toEqual(["mine"])
    })

    it("saves nothing when there is no answer for a minute", async () => {
        vi.useFakeTimers()
        vi.stubGlobal("fetch", (_url: string, { signal }: any) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))))

        const download = toggleFreeBible(bible)
        await vi.advanceTimersByTimeAsync(60000)
        await download

        expect(get(scriptures)).toEqual({})
        expect(get(scripturesCache)).toEqual({})
        expect(get(downloadingBibles)).toEqual([])
        expect(mocks.toast).toHaveBeenCalledWith("error.download_failed")
    })
})

describe("the search", () => {
    const list = [
        { name: "King James Version", language: "eng" },
        {
            name: "Bagong Salin",
            nameLocal: "Tagalog Bagong Salin",
            language: "tgl"
        }
    ]

    it("does not take the space at the end for a word", () => {
        expect(filterBibles(list, "tagalog ")).toEqual([list[1]])
        expect(findFreeBibles("tagalog ", "en-US")).toEqual(FREE_BIBLES)
        expect(findFreeBibles("Filipino", "en-US")).toEqual(FREE_BIBLES)
        expect(findFreeBibles("dating", "en-US")).toEqual([FREE_BIBLES[2]])
        expect(findFreeBibles("king james", "en-US")).toEqual([])
    })

    it("lists them without a search only on a computer in Filipino", () => {
        expect(findFreeBibles("", "en-US")).toEqual([])
        expect(findFreeBibles("", "fil-PH")).toEqual(FREE_BIBLES)
    })
})

describe("the message after a file", () => {
    async function add(...files: any[]) {
        vi.useFakeTimers()
        importBibles(files)
        await vi.advanceTimersByTimeAsync(200)
        return get<string>(alertMessage)
    }
    const file = (name: string, books = [{}]) => ({
        name: "file",
        type: "fsb",
        content: JSON.stringify({ name, books })
    })

    it("has the name of the Bible, as text", async () => {
        expect(await add(file("Ang Salita ng Diyos"))).toBe("<span>Ang Salita ng Diyos was added</span>")
        expect(await add(file("A & <b>"))).toBe("<span>A &amp; &lt;b&gt; was added</span>")
    })

    it("has one line for each Bible", async () => {
        expect(await add(file("One"), file("Two"))).toBe("<span>One was added<br>Two was added</span>")
    })

    it("does not count a broken file as added", async () => {
        for (const broken of [{ name: "bad", content: "{" }, file("Empty", []), { name: "bad", type: "zefania", content: "" }]) {
            const message = await add(broken)
            expect(message).toContain("✕ error.import")
            expect(message).not.toContain("was added")
        }
    })
})
