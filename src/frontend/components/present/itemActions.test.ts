import { writable } from "svelte/store"
import { describe, expect, it, vi } from "vitest"

vi.mock("../../stores", () => Object.fromEntries(["activeEdit", "copyPasteEdit", "overlays", "refreshEditSlide", "showsCache", "templates"].map((id) => [id, writable({})])))
vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: vi.fn() }))
vi.mock("../helpers/show", () => ({ isSlideLocked: () => false }))
vi.mock("./storeShow", () => ({ storeShow: vi.fn() }))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
vi.mock("../../utils/profile", () => ({ getAccess: () => ({}) }))
vi.mock("./setBackground", () => ({ canChangeShow: () => true }))
vi.mock("./templateBackgrounds", () => ({ canChangeTemplate: (id: string) => id === "t" }))
vi.mock("../edit/scripts/itemClipboard", () => ({ filterItemStyle: (style: string, isItem: boolean) => (isItem ? style : ""), getBoxStyle: vi.fn(), getItemStyle: vi.fn() }))
vi.mock("../edit/scripts/itemHelpers", () => ({ DEFAULT_ITEM_STYLE: "left:50px;" }))

import * as stores from "../../stores"
import { history } from "../helpers/history"
import { applyWholeStyle, deleteItems, duplicateItems, getLayerOrder, orderItems, resetWholeStyle, setItemStyles } from "./itemActions"
import type { ItemTarget } from "./itemTarget"
import { storeShow } from "./storeShow"

const { activeEdit, overlays, showsCache, templates } = stores as any
const slide: ItemTarget = { type: "show", showId: "show", slideId: "s" }
const timer: any = { type: "timer", style: "left:1px;", timer: { id: "a", viewType: "circle" } }

function change(selected: number[], action: () => void) {
    let edit: any
    activeEdit.subscribe((a: any) => (edit = a))
    activeEdit.set({ slide: 0, items: selected })
    showsCache.set({ show: { settings: {}, slides: { s: { settings: {}, items: ["a", "b", "c"].map((id) => ({ id, linkId: id, style: "left:10px;top:10px;" })) } } } })
    vi.mocked(storeShow).mockClear()
    action()
    const items: any[] = vi.mocked(storeShow).mock.calls[0]?.[1].slides?.s.items || []
    return { items, ids: items.map(({ id }) => id), selected: edit.items }
}

describe("items of a slide", () => {
    it("move to the front and the back, in the order they had", () => {
        expect(getLayerOrder(4, [2, 0], "front")).toEqual([1, 3, 0, 2])
        expect(getLayerOrder(4, [2, 1], "back")).toEqual([1, 2, 0, 3])
    })
    it("stay selected when the order changes", () => {
        expect(change([0], () => orderItems(slide, [1, 2, 0]))).toMatchObject({ ids: ["b", "c", "a"], selected: [2] })
    })
    it("are not stored when nothing changes", () => {
        change([2], () => orderItems(slide, [0, 1, 2]))
        expect(storeShow).not.toHaveBeenCalled()
    })
    it("are copied and deleted", () => {
        const { items, ids, selected } = change([0, 1], () => duplicateItems(slide, [0, 1]))
        expect(ids).toEqual(["a", "b", "c", "a", "b"])
        expect(items[3]).toEqual({ id: "a", style: "left:50px;top:50px;" })
        expect(selected).toEqual([3, 4])
        expect(change([0, 2], () => deleteItems(slide, [0, 2]))).toMatchObject({ ids: ["b"], selected: [] })
    })
})

describe.each(["template", "overlay"] as const)("items of a %s", (type) => {
    const target: ItemTarget = { type, id: "t" }
    const items = () => ["a", "b"].map((id) => ({ id, style: "left:10px;top:10px;" }))

    it.each([
        ["delete", () => deleteItems(target, [0]), ["b"]],
        ["duplicate", () => duplicateItems(target, [0]), ["a", "b", "a"]],
        ["order", () => orderItems(target, [1, 0]), ["b", "a"]],
        ["style", () => setItemStyles(target, { 1: "left:5px;" }), ["a", "b"]]
    ])("%s is one step, made on a copy", (_name, action, ids) => {
        const store = { t: { items: items() } }
        ;(type === "template" ? templates : overlays).set(store)
        vi.mocked(history).mockClear()
        action()

        expect(history).toHaveBeenCalledTimes(1)
        const step: any = vi.mocked(history).mock.calls[0][0]
        expect(step.id).toBe(type === "template" ? "BACKGROUNDS" : "UPDATE")
        if (type === "overlay") expect(step.location.id).toBe("overlay_items")
        const stored = type === "template" ? step.newData.items.t : step.newData.data
        expect(stored.map(({ id }: any) => id)).toEqual(ids)
        expect(store.t.items).toEqual(items())
    })
})

describe("the whole style", () => {
    it("never changes which timer or file it is", () => {
        const pasted = applyWholeStyle(timer, { keys: { timer: { id: "b", viewType: "line" } }, style: {} }, undefined)
        expect(pasted.timer).toEqual({ id: "a", viewType: "line" })
        expect(resetWholeStyle(timer)).toEqual({ type: "timer", style: "left:50px;", timer: { id: "a" } })
        const picture: any = { type: "media", src: "/a.png", fit: "cover", volume: 0.5, style: "" }
        expect(resetWholeStyle(picture)).toEqual({ type: "media", src: "/a.png", volume: 0.5, style: "left:50px;" })
    })
})
