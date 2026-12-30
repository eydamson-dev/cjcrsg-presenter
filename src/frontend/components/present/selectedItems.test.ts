import { describe, expect, it, vi } from "vitest"

vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: () => null }))
vi.mock("../helpers/media", () => ({ getExtension: (path: string) => path.split(".").pop(), getFileName: (path: string) => path, getMediaType: (extension: string) => (extension === "mp4" ? "video" : "image") }))

import { readCommon } from "./commonTools"
import { getItemName, getSelection, isJustAdded, lineUp, type LineUpTo } from "./selectedItems"

const text: any = { type: "text", style: "", lines: [] }
const olderText: any = { style: "", lines: [] }
const timer: any = { type: "timer", style: "" }
const video: any = { type: "media", src: "/files/hexagons.mp4", style: "" }
const picture: any = { type: "media", src: "/files/house.png", style: "" }
const camera: any = { type: "media", mediaType: "input", src: "/files/hexagons.mp4", style: "" }

describe("the selected items", () => {
    it("are all items when nothing is selected", () => {
        expect(getSelection([video, timer], [])).toEqual({ indexes: [0, 1], kind: "", tab: "present.several_items" })
        expect(getSelection([text, olderText], [])).toEqual({ indexes: [0, 1], kind: "text", tab: "edit.text" })
    })
    it("have the kind of the one that is selected", () => {
        const tabs = [text, picture, video, camera, timer].map((_, i, items) => getSelection(items, [i]).tab)
        expect(tabs).toEqual(["edit.text", "drawer.picture", "items.video", "items.camera", "items.timer"])
    })
    it("can be two of one kind, or two kinds", () => {
        expect(getSelection([timer, text, timer], [2, 0])).toEqual({ indexes: [0, 2], kind: "timer", tab: "items.timer" })
        expect(getSelection([picture, video, text], [0, 1])).toEqual({ indexes: [0, 1], kind: "", tab: "present.several_items" })
    })
    it("have no tab on an empty slide", () => {
        expect(getSelection([], [])).toEqual({ indexes: [], kind: "", tab: "" })
        expect(getSelection([], [1]).tab).toBe("")
    })
    it("leave out one that is gone", () => {
        expect(getSelection([text, timer], [1, 5]).indexes).toEqual([1])
        expect(getSelection([text, timer], [5]).indexes).toEqual([0, 1])
    })
})

describe("the name of an item", () => {
    it("has a space between the lines of a text", () => {
        const line = (value: string) => ({ align: "", text: [{ value, style: "" }] })
        expect(getItemName({ style: "", type: "text", lines: [line("Youth night"), line("Friday")] }).words).toBe("Youth night Friday")
        expect(getItemName({ style: "", type: "text", lines: [] }).key).toBe("present.empty_text")
    })
})

describe("an added item", () => {
    const before = { slide: "a", count: 2 }
    it("is new when it is the last one and selected", () => {
        expect(isJustAdded(before, { slide: "a", count: 3 }, [2])).toBe(true)
    })
    it("is not new on another slide, when nothing was added, or when something else is selected", () => {
        expect(isJustAdded(before, { slide: "b", count: 3 }, [2])).toBe(false)
        expect(isJustAdded(before, before, [2])).toBe(false)
        expect(isJustAdded(before, { slide: "a", count: 3 }, [0])).toBe(false)
        expect(isJustAdded(before, { slide: "a", count: 3 }, [])).toBe(false)
    })
})

describe("line up", () => {
    const box = (left: number, top: number, width: number, height: number, more = "") => `left:${left}px;top:${top}px;width:${width}px;height:${height}px;${more}`
    const boxes = [box(100, 50, 200, 100), box(400, 300, 100, 100), box(700, 600, 300, 200)]
    const places = (styles: string[], to: LineUpTo) => lineUp(styles, to).map((style) => [readCommon(style).left, readCommon(style).top])

    it("uses the outer edges of all boxes", () => {
        expect(places(boxes, "left").map(([left]) => left)).toEqual([100, 100, 100])
        expect(places(boxes, "center").map(([left]) => left)).toEqual([450, 500, 400])
        expect(places(boxes, "right").map(([left]) => left)).toEqual([800, 900, 700])
        expect(places(boxes, "top").map(([, top]) => top)).toEqual([50, 50, 50])
        expect(places(boxes, "middle").map(([, top]) => top)).toEqual([375, 375, 325])
        expect(places(boxes, "bottom").map(([, top]) => top)).toEqual([700, 700, 600])
    })
    it("only moves them in one direction", () => {
        expect(places(boxes, "left").map(([, top]) => top)).toEqual([50, 300, 600])
    })
    it("uses the edges of a turned box as they are seen", () => {
        // seen from 250 to 350, and from 100 to 500
        const turned = box(100, 250, 400, 100, "transform:rotate(90deg);")
        const other = box(400, 300, 100, 100)
        expect(places([turned, other], "left").map(([left]) => left)).toEqual([100, 250])
        expect(places([turned, other], "right").map(([left]) => left)).toEqual([250, 400])
        expect(places([turned, other], "top").map(([, top]) => top)).toEqual([250, 100])
    })
})
