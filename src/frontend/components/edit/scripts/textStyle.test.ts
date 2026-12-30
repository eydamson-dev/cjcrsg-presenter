import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("../../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))

import { getSelectionRange, setCaret } from "./textStyle"

// a line with capitals shown: "ß" is shown as "SS", which is one letter longer
function getLine(...values: string[]) {
    const spans = values.map((value) => {
        const textNode = { nodeName: "#text", nodeType: 3, textContent: value, length: value.length, childNodes: [] }
        return { nodeName: "SPAN", nodeType: 1, textContent: value, innerText: value.toUpperCase(), childNodes: [textNode] }
    })
    return { nodeName: "DIV", nodeType: 1, childNodes: spans, innerText: values.join("").toUpperCase(), textContent: values.join("") } as any
}

afterEach(() => vi.unstubAllGlobals())

describe("the cursor with capitals shown", () => {
    it("is set at the typed letter", () => {
        const line = getLine("Straße ", "hier")
        const range = { setStart: vi.fn(), collapse: vi.fn() }
        vi.stubGlobal("Node", { ELEMENT_NODE: 1, TEXT_NODE: 3 })
        vi.stubGlobal("document", { createRange: () => range })
        vi.stubGlobal("window", { getSelection: () => ({ removeAllRanges: vi.fn(), addRange: vi.fn() }) })

        setCaret({ childNodes: [line] }, { line: 0, pos: 9 })

        // two letters into the second part
        expect(range.setStart).toHaveBeenCalledWith(line.childNodes[1].childNodes[0], 2)
    })

    it("counts the typed letters of a whole line", () => {
        const first = getLine("Straße")
        const second = getLine("hier")
        const parent = { childNodes: [first, second] }
        for (const line of [first, second]) line.contains = (node: any) => node === line
        const anchor = { nodeType: 1, closest: () => parent }

        vi.stubGlobal("Node", { ELEMENT_NODE: 1, TEXT_NODE: 3 })
        vi.stubGlobal("document", { createRange: () => ({ setStart: vi.fn(), setEnd: vi.fn(), toString: () => "" }) })
        const range = { startContainer: first, startOffset: 0, endContainer: second, endOffset: 0 }
        vi.stubGlobal("window", { getSelection: () => ({ anchorNode: anchor, rangeCount: 1, isCollapsed: false, getRangeAt: () => range }) })

        expect(getSelectionRange()[0]).toEqual({ start: 0, end: 6 })
    })
})
