import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ setOutput: vi.fn(), changeShownBackground: vi.fn(), output: null as any, background: null as any, items: [] as any[] }))
vi.mock("../../../stores", () => {
    const ids = ["activeProject", "activeScripture", "activeShow", "drawerTabsData", "editingProjectTemplate", "media", "notFound", "outLocked", "overlays", "scriptureHistory", "scriptures", "scripturesCache", "scriptureSettings", "styles", "templates"]
    return Object.fromEntries(ids.map((id) => [id, writable({})]))
})
vi.mock("../../../classes/Show", () => ({}))
vi.mock("../../../converters/bebliaBible", () => ({ defaultBibleBookNames: {} }))
vi.mock("../../../converters/importHelpers", () => ({}))
vi.mock("../../../IPC/main", () => ({}))
vi.mock("../../../show/slides", () => ({ findBestBreak: () => 3, splitTextContentInHalf: (text: string) => [text.slice(0, 3), text.slice(3)] }))
vi.mock("../../../utils/templates", () => ({
    TemplateHelper: class {
        template = {}
        getItems = () => structuredClone(mocks.items)
        getPlainText = () => JSON.stringify(mocks.items)
        getSetting = () => undefined
        runActions = () => {}
        createSlides = () => [structuredClone(mocks.items)]
    }
}))
vi.mock("../../../utils/language", () => ({}))
vi.mock("../../../values/keys", () => ({}))
vi.mock("../../actions/actions", () => ({ customActionActivation: () => {} }))
vi.mock("../../edit/scripts/textStyle", () => ({ getItemText: (item: any) => JSON.stringify(item.lines) }))
vi.mock("../../helpers/history", () => ({}))
vi.mock("../../helpers/media", () => ({ getMediaStyle: () => ({ filter: "" }) }))
vi.mock("../../helpers/output", () => ({ getAllNormalOutputs: () => [], getFirstActiveOutput: () => mocks.output, getAllActiveOutputs: () => [mocks.output], changeShownBackground: mocks.changeShownBackground, setOutput: mocks.setOutput }))
vi.mock("../../helpers/show", () => ({}))
vi.mock("../../helpers/templateBackground", () => ({ getTemplateOutBackground: () => mocks.background }))
vi.mock("../../service/openService", () => ({}))

import * as stores from "../../../stores"
import { joinRange, moveSelection, playScripture } from "./scripture"

const { activeScripture, drawerTabsData, outLocked, scriptureHistory, scriptures, scripturesCache, scriptureSettings } = stores as any

describe("moveSelection", () => {
    const lengths = { book: 66, chapters: 21, verses: 36 }
    const move = (verses: (number | string)[], left = false, chapter = 3, book = 43) => moveSelection(lengths, { book, chapters: [chapter], verses }, left)

    it("goes on after the last selected verse", () => {
        expect(move([7, 14, 16]).verses).toEqual([17, 18, 19])
        expect(move(["16_1"]).verses).toEqual([17])
        expect(move([1, 2, 3]).verses).toEqual([4, 5, 6])
        expect(move([34, 35]).verses).toEqual([36])
    })
    it("goes into the next chapter and book", () => {
        expect(move([7, 36])).toEqual({ book: 43, chapters: [4], verses: [1, 2] })
        expect(move([36], false, 21)).toEqual({ book: 44, chapters: [1], verses: [1] })
        expect(move([36], false, 21, 66)).toEqual({ book: 66, chapters: [21], verses: [36] })
    })
    it("goes back", () => {
        expect(move([7, 14, 16], true).verses).toEqual([4, 5, 6])
    })
})

describe("joinRange", () => {
    it("writes single verses with a comma", () => {
        expect(joinRange([7, 14, 16])).toBe("7, 14, 16")
        expect(joinRange(["3:16", "3:17", "3:18", "3:20"])).toBe("3:16-18, 20")
    })
})

describe("playScripture", () => {
    const verses = (name: string) => Array.from({ length: 20 }, (_, i) => ({ number: i + 1, text: `${name}${i + 1}` }))
    const bible = (name: string) => ({
        name,
        metadata: {},
        books: [
            {
                number: 43,
                name: "John",
                id: "JHN",
                chapters: [
                    { number: 3, verses: verses(`${name}-3:`) },
                    { number: 4, verses: verses(`${name}-4:`) }
                ]
            }
        ]
    })
    const textOf = (items: any[]) => items.map((item) => item.lines.map((line: any) => line.text.map((a: any) => a.value).join("")).join("|"))
    const toPlay = (data = {}) => {
        const reference = { book: 43, chapters: [3], verses: [[7, 14, 16]] }
        const next = [{ book: 43, chapters: [4], verses: [[1]] }]
        return { reference, scripture: { bible: "both", screens: [], index: 0 }, previous: [], next, prepare: () => {}, isStale: () => false, ...data }
    }

    beforeEach(() => {
        vi.clearAllMocks()
        mocks.items = ["{scripture1_text}", "{scripture2_text}", "{scripture_reference} {scripture_verses}"].map((value) => ({ lines: [{ text: [{ value, style: "font-size: 80px;" }] }] }))
        outLocked.set(false)
        scriptureHistory.set([])
        scriptureSettings.set({ referenceDivider: ",", splitLongVerses: true, longVersesChars: 5 })
        scripturesCache.set({ kjv: bible("K"), rv: bible("R") })
        // verse 1 of the first one is verse 2 of the other
        scriptures.set({ kjv: { name: "K" }, rv: { name: "R" }, both: { name: "Both", collection: { versions: ["kjv", "rv"], offsets: { "rv-43-3": 1 } } } })
        drawerTabsData.set({ scripture: { activeSubTab: "kjv" } })
        activeScripture.set({ reference: { book: 43, chapters: [3], verses: [[2, 1]] } })
    })

    it("shows the given verses, and does not change the selection", async () => {
        const before = structuredClone([get(activeScripture), get(drawerTabsData)])
        expect(await playScripture(toPlay())).toBe(true)

        const [type, slide] = mocks.setOutput.mock.calls[0]
        expect(type).toBe("slide")
        expect(textOf(slide.tempItems)).toEqual(["K-3:7\nK-3:14\nK-3:16", "R-3:8\nR-3:15\nR-3:17", "John 3,7, 14, 16 7, 14, 16"])
        expect(textOf(slide.nextSlides[0]).slice(0, 2)).toEqual(["K-4:1", "R-4:1"])
        expect(slide).toMatchObject({ id: "temp", categoryId: "both", translations: 2, scripture: { bible: "both", index: 0 } })
        expect(get(scriptureHistory)).toMatchObject([{ tabId: "both", text: "K-3:7" }])
        expect([get(activeScripture), get(drawerTabsData)]).toEqual(before)
    })
    it("shows the selected verses like before", async () => {
        scriptureSettings.set({ versesOnIndividualLines: false })
        expect(await playScripture()).toBe(true)
        const slide = mocks.setOutput.mock.calls[0][1]
        expect(textOf(slide.tempItems)[0]).toBe("K-3:1 K-3:2")
        expect(slide.nextSlides).toHaveLength(3)
        expect(slide).not.toHaveProperty("scripture")
        expect(get<any>(activeScripture).reference.verses).toEqual([[2, 1]])
    })
    it("shows the same verses with a new look, and their video goes on", async () => {
        mocks.background = { path: "/sea.mp4", style: { blur: 5 } }
        const put = (background: any, backgroundPath = "/sea.mp4") => (mocks.output = { id: "main", out: { slide: { id: "temp", settings: { backgroundPath } }, background } })
        const getSet = () => mocks.setOutput.mock.calls.map(([type]) => type)
        const play = async (again: "look" | "background") => {
            vi.clearAllMocks()
            await playScripture(toPlay({ again }))
        }

        put({ path: "/sea.mp4" })
        await play("look")
        expect(mocks.setOutput.mock.calls[0][1]).toMatchObject({ silentLookUpdate: true })
        expect(getSet()).toEqual(["slide"])
        expect(mocks.changeShownBackground).toHaveBeenCalledWith("main", { filter: "", style: { blur: 5 }, loop: true })
        expect(get(scriptureHistory)).toEqual([])

        // one that was cleared only comes back when it was just chosen
        put(null)
        await play("look")
        expect(getSet()).toEqual(["slide"])
        await play("background")
        expect(getSet()).toEqual(["slide", "background"])

        put({ path: "/old.mp4" }, "/old.mp4")
        await play("look")
        expect(getSet()).toEqual(["slide", "background"])
        mocks.output = mocks.background = null
    })
    it("shows nothing when it is too late or locked", async () => {
        expect(await playScripture(toPlay({ isStale: () => true }))).toBe(false)
        outLocked.set(true)
        expect(await playScripture(toPlay())).toBe(false)
        expect(mocks.setOutput).not.toHaveBeenCalled()
        expect(get(scriptureHistory)).toEqual([])
    })
})
