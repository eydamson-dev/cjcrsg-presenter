import type { Item } from "../../../types/Show"
import { MAX_FONT_SIZE } from "../edit/scripts/autosize"
import { parseShadowValue } from "../edit/scripts/edit"
import { addStyleString } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { getStyles } from "../helpers/style"

// The edit tools for many text boxes at the same time. Each text keeps everything but the one thing that is changed.

/** A changed field, as it's sent by "EditValues": the new value is in "values", and "value" is the default. */
export interface ToolChange {
    id: string
    key?: string
    type: string
    value: any
    values: { [key: string]: any }
    /** the value is one part of the style, but "values" has all the parts of the text that is shown in the tools */
    valueIndex?: number
}

/** The auto size buttons make the same change as the field on the Edit page. */
export const autoSizeChange = (value: string): ToolChange => ({ id: "textFit", type: "dropdown", value: "none", values: { value } })

const DEFAULT_SIZE = 100
const NO_COLOR = "rgb(0 0 0 / 0)"
const NEW_COLOR = "rgb(0 0 0 / 0.4)"

const isEmpty = (value: any) => value === undefined || value === null || value === ""

/** Returns a changed copy of the item. "defaultStyle" is what a style with many parts looks like in a text without it. */
export function changeItemWithTool(oldItem: Item, change: ToolChange, defaultStyle = ""): Item {
    const item = clone(oldItem)
    const value = change.values.value

    if (change.id === "textFit") return setAutoSize(item, value)

    if (change.id !== "style") {
        // like "list.enabled"
        const [group, key] = change.id.split(".")
        const data = item as any
        if (key) data[group] = { ...(data[group] || {}), [key]: value }
        else data[group] = value
        return item
    }

    if (change.key === "text-align") {
        item.lines?.forEach((line) => {
            // turned off: keep the text that has another alignment
            if (value !== change.value && getStyles(line.align)["text-align"]?.trim() !== change.value) return
            line.align = `text-align: ${value};`
        })
        return item
    }

    item.lines?.forEach((line) => line.text?.forEach((text) => (text.style = changeTextStyle(text.style || "", change, defaultStyle))))
    return item
}

function changeTextStyle(style: string, change: ToolChange, defaultStyle: string) {
    const key = change.key || ""
    const current = (getStyles(style)[key] || "").trim()
    let value = change.values.value

    if (change.type === "toggle") {
        // more than one can be turned on, such as a line under and through the text
        const isOn = String(value || "")
            .split(" ")
            .includes(change.value)
        const others = current.split(" ").filter((a) => a && a !== "none" && a !== change.value)
        value = [...others, ...(isOn ? [change.value] : [])].join(" ")
    } else if (change.valueIndex !== undefined && !isEmpty(value)) {
        value = changePart(current || defaultStyle, String(value), change.valueIndex)
    }

    // nothing to take off
    if (isEmpty(value) && !current) return style
    return addStyleString(style, [key, isEmpty(value) ? null : value])
}

/** Changes one part of a shadow, such as its blur. */
function changePart(current: string, shown: string, index: number) {
    const parts = parseShadowValue(current)
    const newParts = parseShadowValue(shown)
    parts[index] = newParts[index]

    // the shadow in the tools was removed, so changing it adds it again
    if (newParts.includes(NO_COLOR)) {
        const color = parts.indexOf(NO_COLOR)
        if (color > -1) parts[color] = NEW_COLOR
    }
    return parts.join(" ")
}

function setAutoSize(item: Item, value: Item["textFit"]) {
    const oldValue = item.textFit || "none"
    item.textFit = value

    // the text only grows up to its own size, so that has to be bigger than the box
    if (value === "growToFit" && oldValue !== "growToFit") scaleText(item, MAX_FONT_SIZE)
    // and without it the text would be too big
    else if (value !== "growToFit" && getBiggestSize(item) >= MAX_FONT_SIZE) scaleText(item, DEFAULT_SIZE)

    return item
}

const getSize = (style = "") => parseFloat(getStyles(style)["font-size"]) || DEFAULT_SIZE
const getBiggestSize = (item: Item) => Math.max(0, ...(item.lines || []).flatMap((line) => (line.text || []).map((text) => getSize(text.style))))

/** Keeps the difference between the sizes in the item. */
function scaleText(item: Item, biggestSize: number) {
    const scale = biggestSize / (getBiggestSize(item) || DEFAULT_SIZE)
    item.lines?.forEach((line) => line.text?.forEach((text) => (text.style = addStyleString(text.style || "", ["font-size", `${Math.round(getSize(text.style) * scale)}px`]))))
}
