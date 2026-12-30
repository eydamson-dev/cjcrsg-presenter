import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ store: vi.fn(), text: "" }))
vi.mock("../../stores", () => Object.fromEntries(["activeShow", "groups", "showsCache"].map((id) => [id, writable({})])))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../edit/scripts/textStyle", () => {
    const getItemText = (item: any) => (item?.lines || []).flatMap((line: any) => line.text.map((text: any) => text.value)).join("")
    return { getItemText, getSlideText: (slide: any) => (slide?.items || []).map(getItemText).join("") }
})
vi.mock("../edit/scripts/chords", () => ({ createChord: () => ({}) }))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
vi.mock("../helpers/output", () => ({ isEmpty: () => false }))
vi.mock("../helpers/show", () => ({ getGlobalGroup: () => "" }))
vi.mock("../helpers/shows", () => ({ _show: () => ({ get: () => null }) }))
vi.mock("../../show/slides", () => ({ VIRTUAL_BREAK_CHAR: "|" }))
// the text that is given to it is the new text of the song
vi.mock("../show/lyrics/lyricsText", () => ({ setLinesPerSlide: () => mocks.text }))
vi.mock("../show/showOptions", () => ({ toggleShowLock: vi.fn() }))
vi.mock("./songPage", () => ({ writeSong: () => "", readPage: vi.fn(), writePage: vi.fn(), cleanUpLyrics: vi.fn(), getNameLines: vi.fn() }))
vi.mock("./storeShow", () => ({ storeShow: mocks.store }))
vi.mock("./textStyles", () => ({ changeTextItem: vi.fn(), isTextItem: () => true }))
vi.mock("./textTools", () => ({ changeItemWithTool: vi.fn() }))

import * as stores from "../../stores"
import { changeLinesPerSlide } from "./songActions"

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
