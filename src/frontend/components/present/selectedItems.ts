import type { Resolution } from "../../../types/Settings"
import type { Item } from "../../../types/Show"
import { getItemText } from "../edit/scripts/textStyle"
import { getExtension, getFileName, getMediaType } from "../helpers/media"
import { changeCommon, getSeenBox, readCommon } from "./commonTools"

// Which items of a slide the tools are for. Nothing selected means every item.

export interface ItemSelection {
    indexes: number[]
    /** empty for different kinds */
    kind: string
    /** the key of the name of the first tab, where $1 is the number of items. Empty for an empty slide */
    tab: string
}

/** A media item can be three kinds. All others are the type of the item. */
export function getKind(item: Item): string {
    if (item.type !== "media") return item.type || "text"
    if (item.mediaType === "input") return "camera"
    return getMediaType(getExtension(item.src || "")) === "video" ? "video" : "picture"
}

export interface SlideItems {
    slide: string
    count: number
}

/** An item was added to the slide and is selected: its tools should be seen at once. */
export function isJustAdded(before: SlideItems, now: SlideItems, chosen: number[]) {
    return before.slide === now.slide && now.count === before.count + 1 && chosen.length === 1 && chosen[0] === before.count
}

const KIND_NAMES: { [kind: string]: string } = { text: "edit.text", picture: "drawer.picture", chat: "chat.chat" }
export const getKindName = (kind: string) => KIND_NAMES[kind] || `items.${kind}`

export function getSelection(items: Item[], chosen: number[]): ItemSelection {
    const all = items.map((_, i) => i)
    const selected = all.filter((i) => chosen.includes(i))
    const indexes = selected.length ? selected : all

    const kinds = [...new Set(indexes.map((i) => getKind(items[i])))]
    const kind = kinds.length === 1 ? kinds[0] : ""
    return { indexes, kind, tab: kind ? getKindName(kind) : indexes.length ? "present.several_items" : "" }
}

/** The words of a text, or the key of the name of its kind. */
export function getItemName(item: Item) {
    const kind = getKind(item)
    if (kind !== "text") return { key: getKindName(kind), words: "", file: item.type === "media" ? item.device?.name || getFileName(item.src || "") : "" }
    const words = (item.lines || [])
        .map((line) => getItemText({ ...item, lines: [line] }))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    return { key: words ? "" : "present.empty_text", words: words.slice(0, 50), file: "" }
}

// LINE UP

export type LineUpTo = "left" | "center" | "right" | "top" | "middle" | "bottom"

/** The new style of each box, lined up on the outer edges of all of them together. */
export function lineUp(styles: string[], to: LineUpTo, slide?: Resolution): string[] {
    const isAcross = to === "left" || to === "center" || to === "right"
    const [key, length] = isAcross ? (["left", "width"] as const) : (["top", "height"] as const)

    const boxes = styles.map((style) => {
        const box = getSeenBox(style, slide)
        return { start: box[key], end: box[key] + box[length] }
    })
    const start = Math.min(...boxes.map((box) => box.start))
    const end = Math.max(...boxes.map((box) => box.end))

    return styles.map((style, i) => {
        const box = boxes[i]
        const by = to === "left" || to === "top" ? start - box.start : to === "right" || to === "bottom" ? end - box.end : (start + end - box.start - box.end) / 2
        return Math.abs(by) < 0.01 ? style : changeCommon(style, { key, value: readCommon(style)[key] + by })
    })
}
