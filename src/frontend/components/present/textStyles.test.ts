import { describe, expect, it, vi } from "vitest"
import type { Item } from "../../../types/Show"

// the text does not have any line breaks inside of a line
vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))

import { changeTextItem, readTextStyles } from "./textStyles"

const getItem = (): Item =>
    ({
        style: "",
        align: "",
        lines: [
            {
                align: "",
                text: [
                    { value: "Morning light ", style: "font-size: 100px;color: #FFFFFF;" },
                    { value: "is breaking", style: "font-size: 80px;" }
                ]
            },
            { align: "", text: [{ value: "Over every hill", style: "font-size: 100px;" }] }
        ]
    }) as Item

const getSizes = (item: Item) => item.lines!.map((line) => line.text.map((text) => text.style.match(/font-size:\s*(\d+)/)?.[1]))

describe("changing the look of the text", () => {
    it("keeps the difference between sizes when making all of it bigger", () => {
        const item = getItem()
        expect(getSizes(changeTextItem(item, { key: "font-size", value: 10, relative: true }))).toEqual([["110", "90"], ["110"]])
        // the original is not changed
        expect(getSizes(item)).toEqual([["100", "80"], ["100"]])
    })

    it("sets one size for all of it when a number is typed", () => {
        expect(getSizes(changeTextItem(getItem(), { key: "font-size", value: 60 }))).toEqual([["60", "60"], ["60"]])
    })

    it("keeps a line through the text when the line under it changes", () => {
        const item = { ...getItem(), lines: [{ align: "text-align: justify;", text: [{ value: "Word", style: "text-decoration: line-through;" }] }] } as Item
        const getDecoration = (changed: Item) => changed.lines![0].text[0].style.match(/text-decoration:\s*([^;]*)/)?.[1]
        const underlined = changeTextItem(item, { key: "text-decoration", value: "underline" })
        expect(getDecoration(underlined)).toBe("line-through underline")
        expect(getDecoration(changeTextItem(underlined, { key: "text-decoration", value: "" }))).toBe("line-through")
        expect(readTextStyles(item).horizontal).toBe("justify")
    })

    it("only changes the selected words", () => {
        const item = changeTextItem(getItem(), { key: "color", value: "#FFD54A" }, [{ start: 0, end: 7 }, {} as any])
        expect(item.lines![0].text.map(({ value }) => value)).toEqual(["Morning", " light ", "is breaking"])
        expect(item.lines![0].text[0].style).toContain("#FFD54A")
        expect(item.lines![0].text[1].style).toContain("#FFFFFF")
        expect(JSON.stringify(item)).not.toContain("--selected")
        expect(item.lines![1]).toEqual(getItem().lines![1])
    })

    it("reads back what is set", () => {
        let item = getItem()
        expect(readTextStyles(item)).toMatchObject({ font: "CMGSans", horizontal: "center", vertical: "center", bold: false, letters: "" })

        item = changeTextItem(item, { key: "font-family", value: "'Georgia'" })
        item = changeTextItem(item, { key: "font-weight", value: "bold" })
        item = changeTextItem(item, { key: "text-align", value: "start" })
        item = changeTextItem(item, { key: "align-items", value: "end" })
        item = changeTextItem(item, { key: "text-transform", value: "uppercase" })
        expect(readTextStyles(item)).toMatchObject({ font: "Georgia", horizontal: "start", vertical: "end", bold: true, letters: "uppercase" })

        item = changeTextItem(item, { key: "font-weight", value: "" })
        expect(readTextStyles(item).bold).toBe(false)
    })
})
