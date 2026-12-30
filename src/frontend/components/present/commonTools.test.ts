import { describe, expect, it, vi } from "vitest"

vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: () => null }))

import { getStyles } from "../helpers/style"
import { changeCommon, COMMON_LIMITS, copyCommon, getBoxChange, getQuickLook, QUICK_LOOKS, readCommon, type CommonChange, type CommonTool } from "./commonTools"

const BOX = "left:50px;top:88px;width:1820px;height:904px;"
const change = (style: string | undefined, ...changes: CommonChange[]) => changes.reduce((text: string | undefined, a) => changeCommon(text, a), style) as string
const quick = (tool: CommonTool, name: string): CommonChange => ({ key: "quick", tool, name })
const place = (style: string, to: any, slide?: any) => {
    const { left, top, width, height } = readCommon(changeCommon(style, { key: "place", to, slide }))
    return [left, top, width, height].map(Math.round)
}

describe("each value of a box", () => {
    const VALUES: { [key: string]: any } = { behindColor: "#1862AB", borderColor: "#C92A2A", shadowColor: "#FFFFFF", borderLine: "dashed", shadowInside: true, left: 10, top: -20, width: 300, height: 200 }
    Object.entries(COMMON_LIMITS).forEach(([key, { min, max }]) => (VALUES[key] = Math.round(min + (max - min) * 0.3)))

    it.each(Object.keys(VALUES))("%s is read as it was written, and nothing else changes", (key) => {
        for (const style of [undefined, "", BOX + "color: red;"]) {
            const written = changeCommon(style, { key, value: VALUES[key] } as CommonChange)
            expect((readCommon(written, style || "") as any)[key]).toBe(VALUES[key])
            if (style) expect(getStyles(written).color).toBe("red")
        }
    })
    it("keeps and shows a larger older value", () => {
        const older = "padding: 280px;border-width: 90px;transform: rotate(270deg) perspective(5000px);"
        expect(readCommon(older)).toMatchObject({ space: 280, borderWidth: 90, rotate: -90, perspective: 1 })
        expect(getStyles(change(older, quick("shadow", "soft")))).toMatchObject(getStyles(older))
    })
    it("changes one of several filters behind the box", () => {
        expect(change("backdrop-filter: invert(1) blur(5px) contrast(1.2);", { key: "behindBlur", value: 12 })).toBe("backdrop-filter:invert(1) blur(12px) contrast(1.2);")
        expect(change("backdrop-filter: blur(5px);", { key: "behindBlur", value: 0 })).toBe("")
    })
    it("shows an older gradient until a color is chosen", () => {
        const gradient = "linear-gradient(120deg, #FF4136 0%, #800020 100%)"
        const older = `background: ${gradient};`
        expect(readCommon(older)).toMatchObject({ behindColor: gradient, behindStrength: 100 })
        expect(getStyles(change(older, { key: "space", value: 10 })).background).toBe(gradient)
        expect(readCommon(change(older, { key: "behindStrength", value: 40 })).behindStrength).toBe(40)
        expect(change(older, { key: "behindColor", value: "#1862AB" })).toBe("background-color:#1862AB;")
    })
    it("reads colors and lines in every form", () => {
        const behind = (color: string) => [readCommon(`background-color: ${color}`).behindColor, readCommon(`background-color: ${color}`).behindStrength]
        expect(behind("rgba(24, 98, 171, 0.5)")).toEqual(["#1862AB", 50])
        expect(behind("rgb(24 98 171 / 50%)")).toEqual(["#1862AB", 50])
        expect(behind("rgb(24, 98, 171)")).toEqual(["#1862AB", 100])
        expect(behind("#1862ab80")).toEqual(["#1862AB", 50])
        expect(behind("red")).toEqual(["red", 100])
        expect(behind("transparent")).toEqual(["#000000", 0])

        const short = "border: 6px dotted rgb(255 0 0 / 0.5);"
        expect(readCommon(short)).toMatchObject({ borderWidth: 6, borderLine: "dotted", borderColor: "#FF0000", borderStrength: 50 })
        expect(change(short, { key: "borderWidth", value: 9 })).toBe("border-width:9px;border-style:dotted;border-color:rgb(255 0 0 / 0.5);")
    })
    it("changes one shadow of two", () => {
        const older = "box-shadow: inset 1px 2px 3px 4px rgba(0, 0, 0, 0.5), 0 0 9px red;"
        expect(change(older, { key: "shadowX", value: 7 })).toBe("box-shadow:inset 7px 2px 3px 4px rgb(0 0 0 / 0.5), 0 0 9px red;")
    })
})

describe("quick buttons", () => {
    it("set the sliders and are lit, and None removes everything again", () => {
        for (const tool of Object.keys(QUICK_LOOKS) as CommonTool[]) {
            expect(getQuickLook(readCommon(undefined), tool)).toBe("none")
            for (const [name, look] of Object.entries(QUICK_LOOKS[tool])) {
                const style = change(BOX, quick(tool, name))
                expect(readCommon(style)).toMatchObject(look)
                expect(getQuickLook(readCommon(style), tool)).toBe(name)
                expect(change(style, quick(tool, "none"))).toBe(BOX)
            }
        }
        expect(change("", quick("shadow", "soft"))).toBe("box-shadow:0px 0px 60px 6px rgb(0 0 0 / 0.8);")
        expect(getQuickLook(readCommon(change("", { key: "borderWidth", value: 7 })), "border")).toBe("")
    })
    it("a color turns on a tool that is off", () => {
        const color = "#C92A2A"
        const behind = readCommon(change(BOX, { key: "behindColor", value: color }))
        expect(behind).toMatchObject({ behindColor: color, behindStrength: 65 })
        const border = readCommon(change(BOX, { key: "borderColor", value: color }))
        expect(border).toMatchObject({ borderColor: color, borderStrength: 100, borderWidth: 4 })
        const shadow = readCommon(change(BOX, { key: "shadowColor", value: color }))
        expect(shadow).toMatchObject({ shadowColor: color, shadowStrength: 80, shadowSoft: 60, shadowSize: 6 })
    })
    it("a color keeps the values of a tool that is on, and a quick button keeps the color", () => {
        const thick = change("", quick("border", "thick"), { key: "borderLine", value: "dotted" }, { key: "borderColor", value: "#C92A2A" })
        expect(readCommon(thick)).toMatchObject({ borderWidth: 14, borderLine: "dotted" })
        expect(getStyles(change("border-width: 2px 8px;", { key: "borderColor", value: "#C92A2A" }))["border-width"]).toBe("2px 8px")
        expect(readCommon(change(thick, quick("border", "thin")))).toMatchObject({ borderWidth: 4, borderColor: "#C92A2A", borderLine: "dotted" })
    })
})

describe("transform", () => {
    const transform = (style: string, ...changes: CommonChange[]) => getStyles(change(style, ...changes)).transform

    it("turns and stays between -180 and 180", () => {
        const turn = (from: number, by: number) => readCommon(change(`transform: rotate(${from}deg);`, { key: "turn", by })).rotate
        expect([turn(0, -90), turn(180, 90), turn(-120, -90), turn(180, 180), turn(300, 90)]).toEqual([-90, -90, 150, 0, 30])
    })
    it("keeps the other parts, with the perspective first", () => {
        const older = "transform: translateX(5px) rotate(20deg) scaleX(-1.5);"
        expect(transform(older, { key: "tilt", value: 30 }, { key: "perspective", value: 50 })).toBe("perspective(1600px) translateX(5px) rotate(20deg) rotateX(30deg) scaleX(-1.5)")
        expect(transform(older, { key: "flip", axis: "X" }, { key: "flip", axis: "Y" })).toBe("translateX(5px) rotate(20deg) scaleX(1.5) scaleY(-1)")
        expect(change(BOX, { key: "flip", axis: "Y" }, { key: "flip", axis: "Y" })).toBe(BOX)
    })
    it("changes the size around the middle, from when the tab was opened", () => {
        const half = changeCommon(BOX, { key: "size", value: 50 }, BOX)
        expect(readCommon(half, BOX)).toMatchObject({ left: 505, top: 314, width: 910, height: 452, size: 50 })
        expect(readCommon(changeCommon(half, { key: "size", value: 100 }, BOX))).toMatchObject({ left: 50, top: 88, width: 1820, height: 904 })
    })
    it("goes back to when the tab was opened, and keeps the look", () => {
        const changed = change(BOX, quick("border", "thin"), { key: "turn", by: 90 }, { key: "flip", axis: "X" }, { key: "perspective", value: 20 }, { key: "place", to: "stretch" })
        expect(readCommon(changeCommon(changed, { key: "reset" }, BOX))).toEqual(readCommon(change(BOX, quick("border", "thin"))))
    })
    it("copies the look and the turn, without the place", () => {
        const from = change(BOX, quick("behind", "blue"), quick("shadow", "strong"), { key: "turn", by: 90 }, { key: "flip", axis: "X" })
        const to = "left:1px;top:2px;width:300px;height:40px;color:red;padding:9px;transform:skewX(5deg) rotateX(9deg);"
        const pasted = changeCommon(to, { key: "paste", copied: copyCommon(from) })
        expect(readCommon(pasted)).toEqual({ ...readCommon(from), left: 1, top: 2, width: 300, height: 40 })
        expect(getStyles(pasted)).toMatchObject({ color: "red", transform: "skewX(5deg) rotate(90deg) scaleX(-1)" })
    })
})

describe("on the slide", () => {
    const box = (width: number, height: number, turn = 0) => `left:5px;top:5px;width:${width}px;height:${height}px;transform:rotate(${turn}deg);`

    it("fits a wide, a tall and a turned box", () => {
        expect(place(box(800, 200), "fit")).toEqual([0, 300, 1920, 480])
        expect(place(box(200, 400), "fit")).toEqual([690, 0, 540, 1080])
        expect(place(box(1600, 900, 90), "fit")).toEqual([420, 236, 1080, 608])
        // the corners of a square touch the top and bottom
        const side = Math.round(1080 / Math.SQRT2)
        expect(place(box(100, 100, 45), "fit").slice(2)).toEqual([side, side])
    })
    it("counts the shape of the slide", () => {
        // a square on a slide of 4:3: its height is stored for 16:9
        const [left, top, width, height] = place(box(400, 300), "fit", { width: 1440, height: 1080 })
        expect([left, top, width, height]).toEqual([240, 0, 1440, 1080])
    })
    it("stretches and centers", () => {
        expect(place(box(800, 200), "stretch")).toEqual([0, 0, 1920, 1080])
        // the turned box covers the slide
        expect(place(box(800, 200, 90), "stretch")).toEqual([420, -420, 1080, 1920])
        expect(place(box(800, 200), "center")).toEqual([560, 440, 800, 200])
        expect(place(box(800, 200), "centerX")).toEqual([560, 5, 800, 200])
        expect(place(box(800, 200), "centerY")).toEqual([5, 440, 800, 200])
        expect(place("", "center")).toEqual([760, 465, 400, 150])
    })
    it("moves and turns several boxes from their own place", () => {
        const [first, second] = [box(100, 100, 10), "left:500px;transform:rotate(170deg);"]
        const move = getBoxChange({ key: "left", value: 25 }, first)
        expect([move(first), move(second)].map((a) => readCommon(a).left)).toEqual([25, 520])
        const turn = getBoxChange({ key: "rotate", value: 30 }, first)
        expect([turn(first), turn(second)].map((a) => readCommon(a).rotate)).toEqual([30, -170])
    })
})

describe("the Edit window", () => {
    it("keeps the shape of a box when asked to", () => {
        const { width, height } = readCommon(change(BOX, { key: "width", value: 910, keepShape: true }))
        expect([width, height]).toEqual([910, 452])
    })
    it("puts only the typed CSS on the other boxes", () => {
        const typed = getBoxChange({ key: "css", value: "color: red;opacity: 0.5;" }, "color: red;left: 5px;")
        const other = getStyles(typed("color: blue;left: 9px;top: 3px;"))
        expect(other).toEqual({ color: "blue", opacity: "0.5", top: "3px" })
    })
})
