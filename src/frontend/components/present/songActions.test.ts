import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ store: vi.fn(), text: "", locked: [] as string[] }))
vi.mock("../../stores", () => Object.fromEntries(["activeShow", "groups", "showsCache"].map((id) => [id, writable({})])))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../edit/scripts/textStyle", async (importOriginal) => {
    const getItemText = (item: any) => (item?.lines || []).flatMap((line: any) => line.text.map((text: any) => text.value)).join("")
    return { ...(await importOriginal<object>()), getItemText, getSlideText: (slide: any) => (slide?.items || []).map(getItemText).join("") }
})
vi.mock("../edit/scripts/chords", () => ({ createChord: () => ({}) }))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
vi.mock("../helpers/output", () => ({ isEmpty: () => false }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: vi.fn() }))
vi.mock("../helpers/show", () => ({ getGlobalGroup: () => "", isSlideLocked: (_showId: string, id: string) => mocks.locked.includes(id) }))
vi.mock("../helpers/shows", () => ({ _show: () => ({ get: () => null }) }))
vi.mock("../../show/slides", () => ({ VIRTUAL_BREAK_CHAR: "|" }))
// the text that is given to it is the new text of the song
vi.mock("../show/lyrics/lyricsText", () => ({ setLinesPerSlide: () => mocks.text }))
vi.mock("../show/showOptions", () => ({ toggleShowLock: vi.fn() }))
vi.mock("./songPage", () => ({ writeSong: () => "", readPage: vi.fn(), writePage: vi.fn(), cleanUpLyrics: vi.fn(), getNameLines: vi.fn() }))
vi.mock("./storeShow", () => ({ storeShow: mocks.store }))
vi.mock("./textStyles", () => ({ changeTextItem: vi.fn(), isTextItem: (item: any) => !!item?.lines }))
vi.mock("./textTools", () => ({ changeItemWithTool: vi.fn() }))

import * as stores from "../../stores"
import { changeLinesPerSlide, changeSongBox, getSongBox } from "./songActions"

const { showsCache } = stores as any
const slide = (words: string, group: string) => ({ group, color: null, settings: {}, notes: "", items: [{ type: "text", lines: [{ align: "", text: [{ value: words, style: "" }] }] }] })
const PARTS = { a: ["Verse", "Lamps along the river"], b: ["Chorus", "Bread upon the table"], c: ["Bridge", "Doors are open wide"] }
const part = ([group, words]: string[]) => `[${group}]\n${words}`

function setSong(layoutSlides: any[]) {
    const slides = Object.fromEntries(Object.entries(PARTS).map(([id, [group, words]]) => [id, slide(words, group)]))
    showsCache.set({ song: { settings: { activeLayout: "x" }, slides, layouts: { x: { name: "", notes: "", slides: layoutSlides } }, media: {} } })
}

/** The background of every part, after the words were changed to these */
function typeWords(...parts: string[][]) {
    mocks.text = parts.map(part).join("\n\n")
    changeLinesPerSlide("song", {} as any, 2)
    const [, changes] = mocks.store.mock.calls[mocks.store.mock.calls.length - 1]
    return changes.layouts.x.slides.map((data: any) => data.background || null)
}

beforeEach(() => {
    vi.clearAllMocks()
    mocks.locked = []
    setSong([{ id: "a", background: "m1" }, { id: "b" }, { id: "c" }])
})

describe("background of a song when its words change", () => {
    it("stays when the first part is deleted", () => {
        expect(typeWords(PARTS.b, PARTS.c)).toEqual(["m1", null])
    })
    it("stays on the first slide when parts are typed again", () => {
        typeWords(PARTS.b, PARTS.c)
        const [, changes] = mocks.store.mock.calls[0]
        showsCache.set({ song: { ...get<any, any>(showsCache).song, ...changes } })
        expect(typeWords(PARTS.a, PARTS.b, PARTS.c)).toEqual(["m1", null, null])
    })
    it("leaves different pictures on their parts", () => {
        setSong([{ id: "a", background: "m1" }, { id: "b", background: "m2" }, { id: "c" }])
        expect(typeWords(PARTS.a, ["Chorus", "Bread and wine"], PARTS.c)).toEqual(["m1", "m2", null])
    })
})

describe("the box around the words of a song", () => {
    const BOX = "left:50px;top:88px;width:1820px;height:904px;"
    const LOW = "left:50px;top:900px;width:1820px;height:100px;"
    const WORDS = "font-size: 90px;"
    const text = (style: string, words: string) => ({ type: "text", style, autoFontSize: 80, lines: [{ align: "", text: [{ value: words, style: WORDS }] }] })
    const PICTURE = { type: "media", style: BOX, src: "x.png" }

    beforeEach(() => {
        const slides = {
            a: { settings: { template: "t" }, items: [text(BOX, "Lamps along the river"), PICTURE] },
            b: { settings: {}, items: [text(BOX, "Bread upon the table"), text(LOW, "Doors are open wide")] },
            c: { settings: {}, items: [text("", "")] }
        }
        showsCache.set({ song: { settings: { activeLayout: "x", template: "t" }, slides, layouts: { x: { slides: [{ id: "a" }, { id: "b" }, { id: "c" }] } }, media: {} } })
    })
    const last = () => mocks.store.mock.calls[mocks.store.mock.calls.length - 1]
    const boxes = (id: string) => last()[1].slides[id].items.map((item: any) => item.style)

    it("changes every text box, and not the words or a picture", () => {
        changeSongBox("song", { key: "quick", tool: "behind", name: "blue" })
        const blue = "background-color:rgb(24 98 171 / 0.65);"
        expect(boxes("a")).toEqual([BOX + blue, BOX])
        expect(boxes("b")).toEqual([BOX + blue, LOW + blue])
        expect(boxes("c")).toEqual([blue])
        expect(last()[1].slides.b.items[0].lines[0].text[0]).toEqual({ value: "Bread upon the table", style: WORDS })
        expect(last()[1].slides.a.items[0].autoFontSize).toBeUndefined()
    })
    it("no longer takes the box from the template", () => {
        changeSongBox("song", { key: "space", value: 20 })
        expect(last()[1].settings.template).toBeNull()
        expect(last()[1].slides.a.settings.template).toBeUndefined()
    })
    it("leaves a locked slide, and starts from the first one that is not locked", () => {
        mocks.locked = ["a"]
        changeSongBox("song", { key: "corners", value: 30 })
        expect(boxes("a")).toEqual([BOX, BOX])
        expect(boxes("b")[0]).toBe(BOX + "border-radius:30px;")
        expect(getSongBox("song")?.lines?.[0].text[0].value).toBe("Bread upon the table")
    })
    it("moves two boxes of a slide by the same amount", () => {
        changeSongBox("song", { key: "top", value: 98 })
        expect(boxes("b").map((style: string) => style.match(/top:(\d+)/)?.[1])).toEqual(["98", "910"])
    })
    it("is one step to undo for a slider, and for each press of a button", () => {
        changeSongBox("song", { key: "corners", value: 30 })
        expect(last()[2]).toBe("song_box_corners")
        changeSongBox("song", { key: "turn", by: 90 })
        expect(last()[2]).toBe("")
    })
})
