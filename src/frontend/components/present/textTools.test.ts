import { describe, expect, it, vi } from "vitest"
import type { Item } from "../../../types/Show"

vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: () => null }))

import { changeItemWithTool, type ToolChange } from "./textTools"

const getItem = (styles: string[], more: Partial<Item> = {}): Item => ({ style: "", align: "", lines: [{ align: "", text: styles.map((style, i) => ({ value: `Word ${i}`, style })) }], ...more }) as Item
const getStyle = (item: Item, i = 0) => item.lines![0].text[i].style
const style = (key: string, value: any, more: Partial<ToolChange> = {}): ToolChange => ({ id: "style", key, type: "number", value: 0, values: { value }, ...more })

const SHADOW = "2px 2px 10px #000000"
const shadow = (value: string, valueIndex?: number) => style("text-shadow", value, { valueIndex })

describe("changing many text boxes with the edit tools", () => {
    it("only changes one style, and not the original", () => {
        const item = getItem(["font-size: 90px;color: red;", "font-size: 50px;"])
        const changed = changeItemWithTool(item, style("-webkit-text-stroke-width", "7px"))
        expect(getStyle(changed)).toBe("font-size: 90px;color: red;-webkit-text-stroke-width:7px;")
        expect(getStyle(changed, 1)).toBe("font-size: 50px;-webkit-text-stroke-width:7px;")
        expect(getStyle(item)).toBe("font-size: 90px;color: red;")
        expect(changed.lines![0].text.map((a) => a.value)).toEqual(["Word 0", "Word 1"])
    })

    it("only changes one part of a shadow", () => {
        const item = getItem(["text-shadow: 5px 6px 7px rgb(1 2 3 / 0.5);", ""])
        const changed = changeItemWithTool(item, shadow("2px 2px 30px #FF0000", 2), SHADOW)
        expect(getStyle(changed)).toBe("text-shadow:5px 6px 30px rgb(1 2 3 / 0.5);")
        expect(getStyle(changed, 1)).toBe("text-shadow:2px 2px 30px #000000;")
    })

    it("removes a shadow, and adds it when a removed one is changed", () => {
        const removed = changeItemWithTool(getItem(["text-shadow: 5px 6px 7px red;"]), shadow("0 0 0 rgb(0 0 0 / 0)"), SHADOW)
        expect(getStyle(removed)).toBe("text-shadow:0 0 0 rgb(0 0 0 / 0);")
        expect(getStyle(changeItemWithTool(removed, shadow("0 0 9px rgb(0 0 0 / 0)", 2), SHADOW))).toBe("text-shadow:0 0 9px rgb(0 0 0 / 0.4);")
        // it's still removed here when the one in the tools has a shadow
        expect(getStyle(changeItemWithTool(removed, shadow("2px 2px 9px #000000", 2), SHADOW))).toBe("text-shadow:0 0 9px rgb(0 0 0 / 0);")
    })

    it("resets a style, and leaves text without it alone", () => {
        const changed = changeItemWithTool(getItem(["color: red;text-shadow: 1px 1px 1px red;", "color: red;"]), shadow("", 2), SHADOW)
        expect(getStyle(changed)).toBe("color: red;")
        expect(getStyle(changed, 1)).toBe("color: red;")
    })

    it("puts a line through the text and keeps the one under it", () => {
        const item = getItem(["text-decoration: underline;", ""])
        const line = (value: string) => style("text-decoration", value, { type: "toggle", value: "line-through" })
        const on = changeItemWithTool(item, line("line-through"))
        expect([getStyle(on), getStyle(on, 1)]).toEqual(["text-decoration:underline line-through;", "text-decoration:line-through;"])
        const off = changeItemWithTool(on, line(""))
        expect(getStyle(off)).toBe("text-decoration:underline;")
        expect(getStyle(off, 1)).not.toContain("line-through")
    })

    it("only turns off justify where it's turned on", () => {
        const justify = (value: string) => style("text-align", value, { type: "radio", value: "justify" })
        const item = getItem([""])
        item.lines!.push({ align: "text-align: left;", text: [] })
        const on = changeItemWithTool(item, justify("justify"))
        expect(on.lines!.map((a) => a.align)).toEqual(["text-align: justify;", "text-align: justify;"])
        on.lines![1].align = "text-align: left;"
        expect(changeItemWithTool(on, justify("center")).lines!.map((a) => a.align)).toEqual(["text-align: center;", "text-align: left;"])
    })

    it("keeps the other values in a group", () => {
        const item = getItem([""], { list: { enabled: false, style: "square" } } as any)
        const changed = changeItemWithTool(item, { id: "list.enabled", type: "checkbox", value: false, values: { value: true } })
        expect(changed.list).toEqual({ enabled: true, style: "square" })
        expect(changeItemWithTool(getItem([""]), { id: "scrolling.type", type: "dropdown", value: "none", values: { value: "top_bottom" } }).scrolling).toEqual({ type: "top_bottom" })
    })

    it("lets the text grow, and keeps the difference between sizes", () => {
        const fit = (value: string): ToolChange => ({ id: "textFit", type: "dropdown", value: "none", values: { value } })
        const grown = changeItemWithTool(getItem(["font-size: 100px;", "font-size: 50px;"]), fit("growToFit"))
        expect(grown.textFit).toBe("growToFit")
        expect([getStyle(grown), getStyle(grown, 1)]).toEqual(["font-size:800px;", "font-size:400px;"])
        const back = changeItemWithTool(grown, fit("none"))
        expect([getStyle(back), getStyle(back, 1)]).toEqual(["font-size:100px;", "font-size:50px;"])
        // a normal size is not changed
        expect(getStyle(changeItemWithTool(getItem(["font-size: 120px;"]), fit("shrinkToFit")))).toBe("font-size: 120px;")
    })
})
