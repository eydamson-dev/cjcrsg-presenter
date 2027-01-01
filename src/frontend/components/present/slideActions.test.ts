import { writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ store: vi.fn(), history: vi.fn(), locked: [] as string[], order: ["a", "b", "a", "c"] }))
vi.mock("../../stores", () => Object.fromEntries(["activeEdit", "overlays", "selected", "showsCache", "templates"].map((id) => [id, writable({})])))
vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: vi.fn() }))
vi.mock("../helpers/show", () => ({ getLayoutRef: () => mocks.order.map((id) => ({ id })), isSlideLocked: (_showId: string, id: string) => mocks.locked.includes(id) }))
vi.mock("./storeShow", () => ({ storeShow: mocks.store }))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../../utils/profile", () => ({ getAccess: () => ({}) }))
vi.mock("./setBackground", () => ({ canChangeShow: (show: any) => !show.locked }))
vi.mock("./templateBackgrounds", () => ({ canChangeTemplate: (id: string) => id === "t" }))

import * as stores from "../../stores"
import type { CommonChange } from "./commonTools"
import type { ItemTarget } from "./itemTarget"
import { changeSlideBoxes, changeSlideText } from "./slideActions"

const { activeEdit, overlays, selected, showsCache, templates } = stores as any
const slide = (slideId: string): ItemTarget => ({ type: "show", showId: "show", slideId })
const box = (left: number) => `left:${left}px;top:0px;width:100px;height:100px;`
const CORNERS: CommonChange = { key: "corners", value: 30 }
const ROUND = "border-radius:30px;"

let slides: any
function setShow(more = {}) {
    slides = {
        a: { settings: { template: "t" }, items: [{ style: box(10) }, { style: box(500) }, { style: box(900) }] },
        b: { settings: {}, items: [{ style: box(20) }] },
        c: { settings: {}, items: [{ style: box(30) }] }
    }
    showsCache.set({ show: { settings: { template: "t" }, slides, ...more } })
}
const select = (...data: any[]) => selected.set({ id: "slide", data })
const stored = () => mocks.store.mock.calls[0]
const boxes = (id: string) => stored()[1].slides[id].items.map((item: any) => item.style)

beforeEach(() => {
    vi.clearAllMocks()
    mocks.locked = []
    activeEdit.set({ slide: 0, items: [] })
    selected.set({ id: null, data: [] })
    setShow()
})

describe("the boxes of a slide", () => {
    it("changes the chosen items, or all when none are chosen", () => {
        changeSlideBoxes(slide("a"), [1], CORNERS)
        expect(boxes("a")).toEqual([box(10), box(500) + ROUND, box(900)])
        expect(boxes("b")).toEqual([box(20)])
        expect(stored()[1].settings.template).toBeNull()
        expect(stored()[1].slides.a.settings.template).toBeUndefined()
        expect(slides.a.items[1].style).toBe(box(500))

        mocks.store.mockClear()
        changeSlideBoxes(slide("a"), [], CORNERS)
        expect(boxes("a")).toEqual([box(10) + ROUND, box(500) + ROUND, box(900) + ROUND])
    })
    it("moves each chosen item by the same amount, and leaves out one that is gone", () => {
        changeSlideBoxes(slide("a"), [7, 1, 2], { key: "left", value: 510 })
        expect(boxes("a").map((style: string) => style.match(/left:(\d+)/)?.[1])).toEqual(["10", "510", "910"])
    })
    it("also changes the other selected slides, but not a locked one or one of another show", () => {
        mocks.locked = ["c"]
        // the same slide is also at place 2
        select({ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 })
        changeSlideBoxes(slide("a"), [0], CORNERS)
        expect(boxes("a")).toEqual([box(10) + ROUND, box(500), box(900)])
        expect(boxes("b")).toEqual([box(20) + ROUND])
        expect(boxes("c")).toEqual([box(30)])

        mocks.store.mockClear()
        select({ index: 1, showId: "other" })
        changeSlideBoxes(slide("a"), [0], CORNERS)
        expect(boxes("b")).toEqual([box(20)])
    })
    it("goes back to the place each item had when the tab was opened", () => {
        const opened = structuredClone(slides)
        slides.a.items[0].style = box(70)
        slides.a.items[1].style = box(80)
        changeSlideBoxes(slide("a"), [0, 1], { key: "reset" }, opened)
        expect(boxes("a")).toEqual([box(10), box(500), box(900)])
    })
    it("changes nothing when the slide or the show is locked, or the item or slide is gone", () => {
        changeSlideBoxes(slide("gone"), [], CORNERS)
        changeSlideBoxes(slide("a"), [7], CORNERS)
        mocks.locked = ["a"]
        changeSlideBoxes(slide("a"), [], CORNERS)
        mocks.locked = []
        setShow({ locked: true })
        changeSlideBoxes(slide("a"), [], CORNERS)
        expect(mocks.store).not.toHaveBeenCalled()
    })
})

describe.each(["template", "overlay"] as const)("the items of a %s", (type) => {
    const target: ItemTarget = { type, id: "t" }
    const item = () => ({ style: box(10), autoFontSize: 40, lines: [{ align: "", text: [{ value: "Hi", style: "" }] }] })
    let store: any
    beforeEach(() => {
        store = { t: { items: [item()] } }
        ;(type === "template" ? templates : overlays).set(store)
        // the slides that are selected are of a presentation
        select({ index: 1 })
    })
    const step = () => mocks.history.mock.calls[0][0]
    const storedItem = () => (type === "template" ? step().newData.items.t : step().newData.data)[0]

    it("stores one change of text, on a copy", () => {
        changeSlideText(target, [0], { key: "color", value: "#FF0000" })
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(step().id).toBe(type === "template" ? "BACKGROUNDS" : "UPDATE")
        expect(storedItem().lines[0].text[0].style).toContain("#FF0000")
        expect(storedItem().autoFontSize).toBeUndefined()
        expect(store.t.items).toEqual([item()])
    })
    it("stores one change of a box, on a copy", () => {
        changeSlideBoxes(target, [], CORNERS)
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(step().id).toBe(type === "template" ? "BACKGROUNDS" : "UPDATE")
        expect(storedItem().style).toBe(box(10) + ROUND)
        expect(store.t.items).toEqual([item()])
        expect(mocks.store).not.toHaveBeenCalled()
    })
    it("goes back to how it was when the tab was opened", () => {
        const opened: any = { t: { items: [{ style: box(70) }] } }
        changeSlideBoxes(target, [0], { key: "reset" }, opened)
        expect(storedItem().style).toBe(box(70))
    })
})
