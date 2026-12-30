import { describe, expect, it, vi } from "vitest"

// only the list of tools is used
vi.mock("../helpers/array", () => ({ clone: <T>(value: T): T => structuredClone(value) }))
vi.mock("../edit/values/boxes", () => ({ itemBoxes: { text: { icon: "text" }, timer: { icon: "timer" } } }))
vi.mock("../edit/values/item", () => ({ sectionColors: {} }))

import { canAdd, getButtonSections, getDefaultStyle, getEditButtons, isRemoveValue } from "./editButtons"

const input = (key: string, value: any = "", more: any = {}) => ({ id: "style", key, value, type: "number", values: {}, ...more })

const getTextSections = (): any => ({
    default: {
        inputs: [
            [input("font-family"), input("color")],
            [input("font-size"), input("", "none", { id: "textFit", key: undefined })],
            [input("text-decoration", "underline"), input("text-decoration", "line-through")]
        ]
    },
    align: { inputs: [[input("text-align", "left"), input("text-align", "justify")]] },
    text: { inputs: [[input("letter-spacing"), input("word-spacing")], [input("text-transform")]] },
    outline: { expandAutoValue: { style: "10px" }, inputs: [[input("-webkit-text-stroke-width")]] },
    chords: { inputs: [[input("", false, { id: "chords.enabled" })]] },
    CSS: { inputs: [[input("CSS_text")]] }
})
const keys = (section: any) => section.inputs.flat().map((a: any) => `${a.key || a.id}:${a.value}`)

describe("the edit tools as buttons", () => {
    it("leaves out what is in the text controls", () => {
        const sections = getButtonSections(getTextSections(), "text")
        expect(Object.keys(sections)).toEqual(["text", "outline", "chords", "CSS"])
        // auto size is not in a window: it has its own buttons
        expect(Object.values(sections).flatMap(keys)).not.toContain("textFit:none")
        expect(keys(sections.text)).toEqual(["letter-spacing:", "word-spacing:", "text-decoration:line-through", "text-align:justify"])
    })

    it("gives the same sections when it is done again", () => {
        const sections = getButtonSections(getTextSections(), "text")
        expect(getButtonSections(sections, "text")).toBe(sections)
    })

    it("keeps all the tools of other items", () => {
        const timer: any = { default: { inputs: [[input("", "", { id: "timer" })]] }, font: { inputs: [[input("font-family")]] } }
        expect(getButtonSections(timer, "text")).toBe(timer)
        expect(getEditButtons(timer, "text", "timer").map((a) => [a.id, a.name])).toEqual([
            ["default", "items.timer"],
            ["font", "edit.font"]
        ])
    })

    it("puts the seldom used sections in one window, at the end", () => {
        const buttons = getEditButtons(getButtonSections(getTextSections(), "text"), "text")
        expect(buttons.map((a) => a.id)).toEqual(["text", "outline", "more"])
        expect(buttons[2].sections).toEqual(["chords", "CSS"])
    })

    it("knows all the parts of a style, in the right order", () => {
        const shadow: any = {
            inputs: [
                [input("text-shadow", 10, { valueIndex: 2, extension: "px" }), input("text-shadow", "#000000", { valueIndex: 3 })],
                [input("text-shadow", 2, { valueIndex: 0, extension: "px" }), input("text-shadow", 2, { valueIndex: 1, extension: "px" })]
            ]
        }
        expect(getDefaultStyle(shadow, "text-shadow")).toBe("2px 2px 10px #000000")
        expect(getDefaultStyle(shadow, "color")).toBe("")
    })

    it("only has a button to turn on a section that needs one", () => {
        const { outline, chords } = getTextSections()
        expect(canAdd(outline)).toBe(true)
        expect(isRemoveValue(outline)).toBe(false)
        expect(canAdd(chords)).toBe(false)
        expect(canAdd({ expandAutoValue: { "list.enabled": true }, inputs: [[input("", false, { id: "list.enabled" })]] } as any)).toBe(false)
        expect(isRemoveValue({ expandAutoValue: { "text-shadow": "0 0 0 rgb(0 0 0 / 0)" }, inputs: [] } as any)).toBe(true)
    })
})
