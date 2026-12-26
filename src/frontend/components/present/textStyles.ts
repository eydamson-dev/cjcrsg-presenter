import type { Item } from "../../../types/Show"
import { addStyle, addStyleString, getItemStyleAtPos, getLastLineAlign } from "../edit/scripts/textStyle"
import { MAX_FONT_SIZE } from "../edit/scripts/autosize"
import { clone } from "../helpers/array"
import { getStyles } from "../helpers/style"

export type TextSelection = { start: number; end: number }[] | null
export type TextStyleKey = "font-family" | "font-size" | "color" | "font-weight" | "font-style" | "text-decoration" | "text-transform" | "text-align" | "align-items"

export interface TextChange {
    key: TextStyleKey
    value: string | number
    /** add the value to the size each text already has */
    relative?: boolean
}

export interface TextStyles {
    font: string
    size: number
    color: string
    bold: boolean
    italic: boolean
    underline: boolean
    horizontal: string
    vertical: string
    letters: string
}

export const DEFAULT_FONT = "CMGSans"
const DEFAULT_SIZE = 100
const MIN_SIZE = 10

export const isTextItem = (item: Item | undefined) => !!item?.lines && (item.type || "text") === "text"

export function readTextStyles(item: Item | undefined, selection: TextSelection = null): TextStyles {
    const hasSelection = !!selection?.length
    const style = getStyles(item?.lines ? getItemStyleAtPos(item.lines, hasSelection ? selection : null) : "")
    const lineStyle = getStyles(item?.lines ? getLastLineAlign(item, hasSelection ? selection : null) : "")
    const itemStyle = getStyles(item?.align || "")

    return {
        font: (style["font-family"] || DEFAULT_FONT).replace(/['"]/g, "").trim(),
        size: Math.round(parseFloat(style["font-size"]) || DEFAULT_SIZE),
        color: (style.color || "#FFFFFF").trim(),
        bold: isBold(style["font-weight"]),
        italic: (style["font-style"] || "").includes("italic"),
        underline: (style["text-decoration"] || "").includes("underline"),
        horizontal: normalizeAlign(lineStyle["text-align"]),
        vertical: normalizeAlign(itemStyle["align-items"]),
        letters: getLetters(style["text-transform"])
    }
}

const isBold = (weight = "") => weight.includes("bold") || Number(weight) >= 600

function normalizeAlign(value = "") {
    const align = value.trim()
    if (align === "left" || align === "start" || align === "flex-start") return "start"
    if (align === "right" || align === "end" || align === "flex-end") return "end"
    if (align === "justify") return "justify"
    return "center"
}

function getLetters(value = "") {
    const letters = value.trim()
    return letters === "uppercase" || letters === "lowercase" ? letters : ""
}

/** The value in the format that is used in the slides. */
function toStyleValue({ key, value }: TextChange) {
    if (key === "font-size") return `${value}px`
    if (key === "text-align") return value === "start" ? "left" : value === "end" ? "right" : "center"
    if (key === "align-items") return value === "center" ? "center" : `flex-${value}`
    return value || null
}

const hasSelectedText = (selection: TextSelection) => !!selection?.some((a) => a?.start !== undefined && a.start !== a.end)

const clampSize = (size: number) => Math.max(MIN_SIZE, Math.min(MAX_FONT_SIZE, Math.round(size) || DEFAULT_SIZE))

function changeStyle(style: string, change: TextChange) {
    if (change.key === "text-decoration") {
        // text can also have a line through it
        const others = (getStyles(style)[change.key] || "").split(" ").filter((value) => value && value !== "underline" && value !== "none")
        return addStyleString(style, [change.key, [...others, change.value].filter(Boolean).join(" ") || null])
    }

    if (change.key !== "font-size") return addStyleString(style, [change.key, toStyleValue(change)])

    // text can have more than one size, so keep the difference between them
    const currentSize = parseFloat(getStyles(style)["font-size"]) || DEFAULT_SIZE
    const size = change.relative ? currentSize + Number(change.value) : Number(change.value)
    return addStyleString(style, [change.key, `${clampSize(size)}px`])
}

/** Returns a changed copy of the item. Without any selected text, all of the text is changed. */
export function changeTextItem(oldItem: Item, change: TextChange, selection: TextSelection = null): Item {
    const item = clone(oldItem)
    if (!item.lines) return item

    if (change.key === "align-items") {
        item.align = addStyleString(item.align || "", [change.key, toStyleValue(change)])
        return item
    }

    if (change.key === "text-align") {
        item.lines.forEach((line, i) => {
            if (selection?.length && selection[i]?.start === undefined) return
            line.align = `text-align: ${toStyleValue(change)};`
        })
        return item
    }

    if (!hasSelectedText(selection)) {
        item.lines.forEach((line) => line.text?.forEach((text) => (text.style = changeStyle(text.style || "", change))))
        return item
    }

    // split the text at the selection, and change the selected parts
    const marked = addStyle(selection!, item, [SELECTED_MARK, "1"])
    marked.lines?.forEach((line) =>
        line.text?.forEach((text) => {
            if (!getStyles(text.style)[SELECTED_MARK]) return
            text.style = changeStyle(addStyleString(text.style, [SELECTED_MARK, null]), change)
        })
    )

    // the size of a part can't be seen while the size of the whole box is automatic
    if (change.key === "font-size") marked.textFit = "none"
    return marked
}
const SELECTED_MARK = "--selected"
