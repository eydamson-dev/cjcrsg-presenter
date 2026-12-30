import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ merge: vi.fn(), slide: vi.fn(), layouts: vi.fn(), slides: {} as any, added: [] as any[] }))
vi.mock("../../stores", () => Object.fromEntries(["activeEdit", "activePopup", "activeProject", "activeShow", "alertMessage", "cachedShowsData", "categories", "deletedShows", "groups", "notFound", "projects", "refreshEditSlide", "renamedShows", "shows", "showsCache", "templates"].map((id) => [id, writable({})])))
vi.mock("../../show/slides", () => ({ breakLongLines: vi.fn(), removeItemValues: (items: any[]) => items.map((item) => (item.lines ? { ...item, lines: [{ text: [{ style: item.lines[0].text[0].style, value: "" }] }] } : item)) }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../../utils/save", () => ({ save: vi.fn() }))
vi.mock("../../values/empty", () => ({ EMPTY_SHOW_SLIDE: {} }))
vi.mock("../actions/actions", () => ({ customActionActivation: vi.fn() }))
vi.mock("../edit/scripts/textStyle", () => ({ getItemText: (item: any) => (item.lines || []).flatMap((line: any) => line.text.map((a: any) => a.value)).join("") }))
vi.mock("../library/kinds", () => ({ getItemKind: () => "song" }))
vi.mock("../present/presentScreen", () => ({ isEditingSlides: () => false }))
vi.mock("./history", () => ({ history: vi.fn() }))
vi.mock("./historyHelpers", () => ({ _updaters: {} }))
vi.mock("./mover", () => ({ addToPos: vi.fn() }))
vi.mock("./output", () => ({ getItemsCountByType: vi.fn(), isEmptyOrSpecial: vi.fn(), mergeWithTemplate: mocks.merge, updateActiveSceneOutputs: vi.fn(), updateLayoutsFromTemplate: mocks.layouts, updateSlideFromTemplate: mocks.slide }))
vi.mock("./setShow", () => ({ loadShows: vi.fn(), saveTextCache: vi.fn() }))
vi.mock("./show", () => ({ getShowCacheId: () => "song" }))
vi.mock("./showActions", () => ({ getItemWithMostLines: vi.fn() }))
vi.mock("./shows", () => ({
    _show: () => ({
        get: (key: string) => (key === "slides" ? mocks.slides : "x"),
        set: vi.fn(),
        slides: ([id]: string[]) => ({ get: () => [mocks.slides[id]], set: vi.fn(), items: () => ({ get: () => [mocks.slides[id].items] }), add: (slides: any[]) => mocks.added.push(...slides) }),
        layouts: () => ({ ref: () => [Object.keys(mocks.slides).map((id, index) => ({ id, type: "parent", index, layoutIndex: index }))], slides: () => ({ add: vi.fn() }) })
    })
}))

import * as stores from "../../stores"
import { historyActions } from "./historyActions"

const { activeShow, showsCache, templates } = stores as any
const ITEMS = [{ type: "text", lines: [{ text: [{ value: "Lamps along the river" }] }] }]

beforeEach(() => {
    vi.clearAllMocks()
    mocks.slides = { a: {} }
    activeShow.set({ id: "song" })
    mocks.slide.mockImplementation((slide: any) => slide)
    mocks.layouts.mockImplementation((layouts: any, media: any) => ({ layouts, media }))
    showsCache.set({ song: { settings: { activeLayout: "x" }, slides: { a: { settings: {}, items: structuredClone(ITEMS) } }, layouts: { x: { slides: [{ id: "a" }] } }, media: {} } })
})

describe("a template without a text box", () => {
    it("gives its color and background, and leaves the words", () => {
        templates.set({ picture: { items: [], settings: { backgroundPath: "/a.png", backgroundColor: "#000000", overlayId: "o" } } })
        const obj = { id: "TEMPLATE", newData: { id: "picture", data: { createItems: true } }, location: {} } as any
        historyActions({ obj, undo: null }).TEMPLATE()

        const slide = get<any, any>(showsCache).song.slides.a
        expect(slide.items).toEqual(ITEMS)
        expect(slide.settings.color).toBe("#000000")
        expect(mocks.merge).not.toHaveBeenCalled()
        expect(mocks.slide.mock.calls[0][1].settings.overlayId).toBe("")
        expect(mocks.layouts.mock.calls[0][2].settings.backgroundPath).toBe("/a.png")
    })
})

describe("a template without a color", () => {
    it("leaves the color of the slide when the show is opened", () => {
        mocks.slide.mockImplementation((slide: any) => ({ ...slide, settings: { ...slide.settings, color: "" } }))
        showsCache.update((a: any) => {
            a.song.slides.a.settings = { color: "#1862AB" }
            return a
        })
        templates.set({ plain: { items: [], settings: {} } })
        historyActions({ obj: { id: "TEMPLATE", save: false, newData: { id: "plain", data: { createItems: true } }, location: {} } as any, undo: null }).TEMPLATE()

        expect(get<any, any>(showsCache).song.slides.a.settings.color).toBe("#1862AB")
    })
})

describe("a new slide", () => {
    const text = (value: string, style = "top: 10px;") => ({ type: "text", style, lines: [{ text: [{ value, style: "color: red;" }] }] })

    function addSlide(slides: any[][], newData: any = { onlyText: true }) {
        mocks.slides = Object.fromEntries(slides.map((items, i) => [`s${i}`, { items }]))
        mocks.added = []
        const obj = { id: "SLIDES", newData, location: {} } as any
        historyActions({ obj, undo: null }).SLIDES()
        return obj.newData.data[0].items
    }

    it("has only the empty text of the last slide with words", () => {
        const items = addSlide([
            [text("Lamps"), text(""), { type: "media" }],
            [{ type: "media" }, { type: "timer" }, text("  ")]
        ])
        expect(items).toEqual([{ type: "text", style: "top: 10px;", lines: [{ text: [{ value: "", style: "color: red;" }] }] }])
    })

    it("is empty when no slide has words", () => {
        expect(addSlide([[{ type: "media" }], [text("")]])).toEqual([])
    })

    it("copies the slide before for another caller", () => {
        expect(addSlide([[text("Lamps"), { type: "timer" }]], {}).map((a: any) => a.type)).toEqual(["text", "timer"])
    })
})
