import { describe, expect, it } from "vitest"
import { readSelection, readText } from "./readText"

const text = (value: string) => ({ nodeName: "#text", nodeType: 3, textContent: value, childNodes: [] }) as any
const br = () => ({ nodeName: "BR", nodeType: 1, childNodes: [] }) as any
const elem = (nodeName: string, children: any[], extra: object = {}) => ({ nodeName, nodeType: 1, childNodes: children, ...extra }) as any
const span = (...children: any[]) => elem("SPAN", children)
const line = (...children: any[]) => elem("DIV", children, { classList: { contains: (name: string) => name === "break" } })

describe("readText", () => {
    it("reads plain text", () => {
        expect(readText(span(text("Morning light")))).toBe("Morning light")
        expect(readText(text("is breaking"))).toBe("is breaking")
    })

    it("gives a line break for each <br>", () => {
        expect(readText(span(text("one"), br(), text("two")))).toBe("one\ntwo")
    })

    it("reads an empty line as one line break, and nothing extra", () => {
        expect(readText(span(br()))).toBe("\n")
        expect(readText(span(text(""), br()))).toBe("\n")
        expect(readText(span())).toBe("")
    })

    it("joins the text of several spans", () => {
        expect(readText(elem("DIV", [span(text("Morning ")), span(text("light"))]))).toBe("Morning light")
    })

    it("gives the typed letters when the style shows capitals", () => {
        const shown = elem("SPAN", [text("Straße")], { style: "text-transform: uppercase;", innerText: "STRASSE" })
        expect(readText(shown)).toBe("Straße")
    })

    it("leaves out comments", () => {
        expect(readText(elem("SPAN", [{ nodeName: "#comment", nodeType: 8, textContent: "x", childNodes: [] }, text("a")]))).toBe("a")
    })
})

describe("readSelection", () => {
    const getSelection = (shown: string, parts: any[], inTextBox = true) =>
        ({
            toString: () => shown,
            getRangeAt: () => ({
                commonAncestorContainer: { nodeType: 1, closest: () => (inTextBox ? {} : null) },
                cloneContents: () => ({ nodeName: "#document-fragment", nodeType: 11, childNodes: parts })
            })
        }) as any

    it("gives the typed letters of a part of a line", () => {
        expect(readSelection(getSelection("MORNING LIGHT", [span(text("Morning ")), span(text("light"))]))).toBe("Morning light")
    })

    it("keeps the lines apart, also an empty one", () => {
        const parts = [line(span(text("One"))), line(span(br())), line(span(text("Two")))]
        expect(readSelection(getSelection("ONE\n\nTWO", parts))).toBe("One\n\nTwo")
    })

    it("leaves other text as it is", () => {
        expect(readSelection(getSelection("Shown", [], false))).toBe("Shown")
        expect(readSelection(getSelection("", []))).toBe("")
        expect(readSelection(null)).toBe("")
    })
})
