import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ load: vi.fn(), loadShows: vi.fn(), create: vi.fn(), toast: vi.fn(), canAdd: null as any, service: null as any }))
vi.mock("../../stores", () => Object.fromEntries(["activePage", "activeScripture", "activeShow", "drawerTabsData", "scriptures", "showsCache"].map((id) => [id, writable({})])))
vi.mock("../../utils/common", () => ({ newToast: mocks.toast, wait: () => new Promise(() => {}) }))
vi.mock("../service/openService", () => ({ canAddToService: (mocks.canAdd = writable(true)), openService: (mocks.service = writable({ id: "sunday" })) }))
vi.mock("../helpers/setShow", () => ({ loadShows: mocks.loadShows }))
vi.mock("../helpers/historyHelpers", async () => {
    const { drawerTabsData } = (await import("../../stores")) as any
    return { setDrawerTabData: (id: string, activeSubTab: string) => drawerTabsData.set({ [id]: { activeSubTab } }) }
})
vi.mock("../drawer/bible/scripture", () => ({
    loadJsonBible: mocks.load,
    createScriptureShow: mocks.create,
    formatBibleText: (text: string) => text,
    getVerseIdParts: (id: string | number) => {
        const [, number, subverse, endNumber] = String(id).match(/(\d+)(?:_(\d+))?(?:-(\d+))?/) || []
        return { id: Number(number), subverse: Number(subverse) || 0, endNumber: Number(endNumber) || 0 }
    },
    // the same as the real one, for whole verses
    scriptureRangeSelect: (e: any, current: string[], id: string, available: { id: string }[]) => {
        if (e.ctrlKey || e.metaKey) return current.includes(id) ? current.filter((a) => a !== id) : [...current, id]
        const [from, to] = [Number(current[current.length - 1]), Number(id)].sort((a, b) => a - b)
        return [...new Set([...current, ...available.map((a) => a.id).filter((a) => Number(a) > from && Number(a) < to), id])]
    }
}))

import * as stores from "../../stores"
import { addPlacesToService, addVersesToService, clearSelection, getCloseChapter, getScriptureSource, getSelectionName, openBiblePage, openItemPage, openChapter, openedBible, reopenChapter, selectChapter, selectVerses } from "./openBible"

const { activePage, activeScripture, activeShow, drawerTabsData, scriptures, showsCache } = stores as any
const reference = () => get<any>(activeScripture).reference
const name = () => getSelectionName(reference(), get(openedBible))
const ctrl = { ctrlKey: true }

// verse 30 and 31 are one in the "joined" Bible, and it has no verse 7
function createBible(isJoined = false) {
    const getVerses = () => Array.from({ length: 36 }, (_, i) => ({ number: i + 1, ...(isJoined && i === 29 && { endNumber: 31 }) })).filter((a) => !isJoined || ![7, 31].includes(a.number))
    const books = [42, 43].map((number) => ({ number, name: `Book ${number}`, chapters: [1, 2, 3, 4].map((chapter) => ({ number: chapter, verses: getVerses() })) }))
    return {
        data: { books, metadata: {} },
        getBooksData: () => books.map(() => ({ category: { id: "gospels", color: "red" } })),
        getBook: async (number: number) => {
            const data = books.find((a) => a.number === number)!
            return { data, getChapter: async (chapter: number) => ({ data: data.chapters[chapter - 1], getVerse: (verse: number) => ({ getHTML: () => `Verse ${verse}` }) }) }
        }
    }
}

beforeEach(async () => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.load.mockImplementation(async (id: string) => createBible(id === "joined"))
    mocks.create.mockResolvedValue(true)
    mocks.canAdd.set(true)
    mocks.service.set({ id: "sunday" })
    activePage.set("show")
    scriptures.set({ kjv: {}, joined: {}, both: { collection: { versions: ["joined", "kjv"], previewIndex: 1 } } })
    drawerTabsData.set({ scripture: { activeSubTab: "kjv" } })
    activeScripture.set({})
    await openChapter(43, 3)
})

describe("opening a chapter", () => {
    it("stores the chapter, without a selected verse", () => {
        expect(get(activeScripture)).toEqual({ id: "kjv", reference: { book: 43, chapters: [3], verses: [[]] } })
        expect(get(openedBible)).toMatchObject({ id: "kjv", book: 43, chapters: [1, 2, 3, 4], chapter: 3, error: "" })
        expect(get(openedBible).verses?.[15]).toEqual({ id: "16", number: 16, endNumber: 0, html: "Verse 16" })
    })

    it("opens the first one there is when it is not in the Bible", async () => {
        await openChapter(99, 80)
        expect(reference()).toEqual({ book: 42, chapters: [1], verses: [[]] })
    })

    it("only keeps the last one that was asked for", async () => {
        const first = openChapter(43, 1)
        expect(await Promise.all([first, openChapter(43, 2)])).toEqual([false, true])
        expect(get(openedBible).chapter).toBe(2)
    })

    it("does not keep loading when it fails, and can be tried again", async () => {
        mocks.load.mockRejectedValueOnce(new Error("no internet"))
        expect(await openChapter(43, 4)).toBe(false)
        expect(get(openedBible)).toMatchObject({ error: "failed", book: 43, chapter: 4 })

        expect(await openChapter(43, 4)).toBe(true)
        expect(get(openedBible).error).toBe("")
    })

    it("goes to the chapters beside it, also in another book", async () => {
        const go = async (step: 1 | -1) => {
            const close = getCloseChapter(get(openedBible), step)
            if (!close) return null
            await openChapter(close.book, close.chapter)
            return `${get(openedBible).book} ${get(openedBible).chapter}`
        }
        expect([await go(1), await go(1)]).toEqual(["43 4", null])

        await openChapter("43", 2)
        expect([await go(-1), await go(-1), await go(1)]).toEqual(["43 1", "42 4", "43 1"])

        await openChapter(42, 1)
        expect(await go(-1)).toBe(null)
        expect(getCloseChapter({ ...get(openedBible), chapters: [], chapter: null }, 1)).toBe(null)
    })

    it("tries the last chapter of a book again", async () => {
        mocks.load.mockRejectedValueOnce(new Error("no internet"))
        await openChapter(42, "last")
        expect(get(openedBible).error).toBe("failed")

        await reopenChapter()
        expect(get(openedBible)).toMatchObject({ book: 42, chapter: 4, error: "" })
    })

    it("opens another Bible when the open one was removed", async () => {
        scriptures.set({ joined: {}, kjv: { favorite: true } })
        drawerTabsData.set({ scripture: { activeSubTab: "removed" } })
        await openChapter(43, 3)
        expect(get<any>(drawerTabsData).scripture.activeSubTab).toBe("kjv")
    })

    it("reads the chosen Bible of a collection", async () => {
        drawerTabsData.set({ scripture: { activeSubTab: "both" } })
        await openChapter(43, 3)
        expect(get(openedBible).id).toBe("kjv")
        expect(get<any>(drawerTabsData).scripture.activeSubTab).toBe("both")
    })
})

describe("selecting verses", () => {
    it("selects one, and more with Ctrl in any order", () => {
        selectVerses("3")
        selectVerses("16")
        selectVerses("7", ctrl)
        selectVerses("14", ctrl)
        expect(reference().verses).toEqual([["16", "7", "14"]])
        expect(name()).toBe("3:7, 14, 16")
    })

    it("removes a selected verse with Ctrl", () => {
        selectVerses("16")
        selectVerses("17", ctrl)
        selectVerses("16", ctrl)
        expect(reference()).toEqual({ book: 43, chapters: [3], verses: [["17"]] })

        selectVerses("17", ctrl)
        expect(reference()).toEqual({ book: 43, chapters: [3], verses: [[]] })
        expect(name()).toBe("")
    })

    it("selects up to there with Shift", () => {
        selectVerses("20", { shiftKey: true })
        selectVerses("16", { shiftKey: true })
        expect(name()).toBe("3:16-20")
    })

    it("selects over two chapters", async () => {
        await openChapter(43, 4)
        selectVerses("1")
        await openChapter(43, 3)
        selectVerses("36", ctrl)
        expect(reference()).toEqual({ book: 43, chapters: [3, 4], verses: [["36"], ["1"]] })
        expect(name()).toBe("3:36-4:1")

        selectVerses("2")
        expect(reference()).toEqual({ book: 43, chapters: [3], verses: [["2"]] })
    })

    it("does not keep verses of another book", async () => {
        selectVerses("16")
        await openChapter(42, 3)
        expect(reference()).toEqual({ book: 42, chapters: [3], verses: [[]] })
    })

    it("selects the chapter, and clears it", () => {
        selectChapter()
        expect(name()).toBe("3:1-36")
        clearSelection()
        expect(reference().verses).toEqual([[]])
    })

    it("follows the verses of another Bible", async () => {
        selectVerses("7")
        selectVerses("31", ctrl)
        drawerTabsData.set({ scripture: { activeSubTab: "joined" } })
        await openChapter(43, 3)
        expect(reference().verses).toEqual([["30-31"]])
        expect(name()).toBe("3:30-31")

        selectVerses("33", { shiftKey: true })
        expect(name()).toBe("3:30-33")
        selectVerses("30-31", ctrl)
        expect(name()).toBe("3:32-33")
    })
})

describe("opening the page and adding", () => {
    it("opens with verses selected", async () => {
        await openBiblePage({ reference: { book: 43, chapters: [2], verses: [[4, "5_1", "5_2"]] } })
        expect(get(activePage)).toBe("bible")
        expect(get(openedBible).chapter).toBe(2)
        expect(reference().verses).toEqual([["4", "5"]])
    })

    it("adds only when something is selected and a service is open", async () => {
        expect(await addVersesToService()).toBe(false)
        expect(mocks.toast).not.toHaveBeenCalled()

        selectVerses("16")
        mocks.canAdd.set(false)
        expect(await addVersesToService()).toBe(false)
        expect(mocks.toast).toHaveBeenCalledWith("bible.no_service")
        expect(mocks.create).not.toHaveBeenCalled()

        mocks.canAdd.set(true)
        expect(await Promise.all([addVersesToService(), addVersesToService()])).toEqual([true, false])
        expect(mocks.create).toHaveBeenCalledTimes(1)
    })

    it("tells when it could not be added", async () => {
        selectVerses("16")
        mocks.create.mockRejectedValue(new Error("no internet"))
        expect(await addVersesToService()).toBe(false)
        expect(mocks.toast).toHaveBeenCalledWith("bible.not_added")
    })
})

describe("adding places", () => {
    const luke = [9, 10].map((verse) => ({ book: 42, chapter: 4, verse }))
    const john = [{ book: 43, chapter: 1, verse: 1 }]
    let running = 0
    let added: any[] = []

    beforeEach(() => {
        added = []
        mocks.create.mockImplementation(async () => {
            const own = reference()
            expect(++running).toBe(1)
            await new Promise((resolve) => setTimeout(resolve, 1))
            running--
            added.push(own)
            return true
        })
    })

    it("adds each as its own item, one after the other, and keeps the selection and the page", async () => {
        selectVerses("16")
        const adding = addPlacesToService([luke, [], john])
        // chosen while it is adding
        expect(reference().verses).toEqual([["16"]])
        selectVerses("20")

        expect(await adding).toBe(2)
        expect(added).toEqual([
            { book: 42, chapters: [4], verses: [[9, 10]] },
            { book: 43, chapters: [1], verses: [[1]] }
        ])
        expect(reference().verses).toEqual([["20"]])
        expect(get(activePage)).toBe("show")
        expect(mocks.toast).not.toHaveBeenCalled()
    })

    it("needs a service, and is not started twice", async () => {
        mocks.canAdd.set(false)
        expect(await addPlacesToService([luke])).toBe(0)
        expect(mocks.toast).toHaveBeenCalledWith("bible.no_service")

        mocks.canAdd.set(true)
        expect(await Promise.all([addPlacesToService([luke]), addPlacesToService([luke])])).toEqual([1, 0])
    })

    it("stops when another service is opened", async () => {
        const adding = addPlacesToService([luke, john])
        mocks.service.set({ id: "youth" })
        expect(await adding).toBe(1)
        expect(mocks.toast).toHaveBeenCalledWith("bible.not_added")
    })

    it("tells when it fails, and can be tried again", async () => {
        mocks.create.mockRejectedValueOnce(new Error("no internet"))
        expect(await addPlacesToService([luke, john])).toBe(0)
        expect(mocks.toast).toHaveBeenCalledWith("bible.not_added")
        expect(await addPlacesToService([luke])).toBe(1)
    })
})

describe("opening an item of the service", () => {
    const scripture = (data: any = {}) => ({ reference: { type: "scripture", data: { collection: "kjv", book: 43, chapter: 2, chapters: [2], verses: [["4", "5"]], ...data } } })
    const items: any = { song: { reference: undefined }, john: scripture(), gone: scripture({ collection: "removed" }), older: scripture({ chapters: undefined }) }

    async function open(id: string, type?: string) {
        activeShow.set({ id, type })
        await openItemPage({ id, type })
    }

    beforeEach(() => {
        showsCache.set({})
        mocks.loadShows.mockImplementation(async ([id]: string[]) => showsCache.update((a: any) => ({ ...a, [id]: items[id] })))
    })

    it("opens a scripture on the Bible page, with its verses selected", async () => {
        await open("john")
        expect(get(activePage)).toBe("bible")
        expect(reference()).toMatchObject({ book: 43, chapters: [2], verses: [["4", "5"]] })
    })

    // or a "Next" for two outputs would also show the verses
    it("changes the page after what is running now", async () => {
        showsCache.set({ john: items.john })
        const opening = open("john")
        expect(get(activePage)).toBe("show")
        await opening
        expect(get(activePage)).toBe("bible")
    })

    it("opens everything else on the Present page", async () => {
        for (const [id, type] of [["song"], ["picture.jpg", "image"], ["gone"]]) {
            activePage.set("bible")
            await open(id, type)
            expect(get(activePage)).toBe("show")
        }
    })

    it("stays on other pages", async () => {
        activePage.set("stage")
        await open("john")
        expect(get(activePage)).toBe("stage")
    })

    it("does nothing when another item was opened while it was loading", async () => {
        const loading = open("john")
        activeShow.set({ id: "song" })
        await loading
        expect(get(activePage)).toBe("show")
    })

    it("knows the Bible and the verses of a scripture", () => {
        const bibles: any = { local: { name: "K", id: "kjv" } }
        expect(getScriptureSource({ id: "a" }, items.john, bibles)).toEqual({ tab: "local", reference: { book: 43, chapters: [2], verses: [["4", "5"]] } })
        expect(getScriptureSource({ id: "a" }, items.older, { kjv: { name: "K" } })?.reference.chapters).toEqual([2])
        expect(getScriptureSource({ id: "a" }, items.gone, bibles)).toBeNull()
        expect(getScriptureSource({ id: "a" }, items.song as any, bibles)).toBeNull()
    })
})
