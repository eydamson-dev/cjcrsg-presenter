import { get } from "svelte/store"
import type { Item, Show } from "../../../types/Show"
import { activeEdit, copyPasteEdit, refreshEditSlide, showsCache } from "../../stores"
import { filterItemStyle, getBoxStyle, getItemStyle } from "../edit/scripts/itemClipboard"
import { DEFAULT_ITEM_STYLE } from "../edit/scripts/itemHelpers"
import { itemBoxes, type EditInput } from "../edit/values/boxes"
import { clone } from "../helpers/array"
import { isSlideLocked } from "../helpers/show"
import { changeCommon, readCommon } from "./commonTools"
import { storeShow } from "./storeShow"

// What the tabs do with whole items: their order, copies, places, and all of their style. Each is one step to undo.

export type ItemAction = "front" | "back" | "duplicate" | "delete" | "copyStyle" | "resetStyle" | "pasteStyle" | "pasteToAll"

type ChangeItems = (items: Item[], slideId: string) => Item[]

/** Returns false when it is locked or gone. */
function changeItems(showId: string, slideIds: string[], change: ChangeItems, keepTemplate = false, override = "") {
    const show = get(showsCache)[showId]
    if (!show || show.locked) return false

    const slides = clone(show.slides)
    const unlocked = slideIds.filter((id) => slides[id] && !isSlideLocked(showId, id))
    if (!unlocked.length) return false

    unlocked.forEach((id) => {
        slides[id].items = change(slides[id].items || [], id)
        if (!keepTemplate && slides[id].settings?.template) delete slides[id].settings.template
    })

    // a template would change the items back the next time the show is opened
    const settings: Show["settings"] = keepTemplate ? show.settings : { ...clone(show.settings), template: null }
    storeShow(showId, { slides, settings }, override)
    return true
}

function select(items: number[]) {
    activeEdit.update((a) => ({ ...a, items }))
    // the items are drawn by their place in the list
    refreshEditSlide.set(true)
}

/** "order" has the old indexes in the new order. The same items stay selected. */
export function orderItems(showId: string, slideId: string, order: number[]) {
    if (order.every((a, i) => a === i)) return
    if (!changeItems(showId, [slideId], (items) => order.map((i) => items[i]).filter(Boolean), true)) return
    select(
        get(activeEdit)
            .items.map((i) => order.indexOf(i))
            .filter((i) => i > -1)
    )
}

/** The last item is in front of the others. */
export function getLayerOrder(count: number, chosen: number[], to: "front" | "back") {
    const all = Array.from({ length: count }, (_, i) => i)
    const moved = all.filter((i) => chosen.includes(i))
    const others = all.filter((i) => !chosen.includes(i))
    return to === "front" ? [...others, ...moved] : [...moved, ...others]
}

// a copy right on top of the first one can't be seen
const COPY_DISTANCE = 40

export function duplicateItems(showId: string, slideId: string, indexes: number[]) {
    let first = 0
    const isChanged = changeItems(showId, [slideId], (items) => {
        first = items.length
        const copies = indexes.map((i) => {
            const { linkId: _link, fromTemplate: _template, ...copy } = clone(items[i])
            const { left, top } = readCommon(copy.style)
            const style = changeCommon(copy.style, { key: "left", value: left + COPY_DISTANCE })
            return { ...copy, style: changeCommon(style, { key: "top", value: top + COPY_DISTANCE }) }
        })
        return [...items, ...copies]
    })
    if (isChanged) select(indexes.map((_, i) => first + i))
}

export function deleteItems(showId: string, slideId: string, indexes: number[]) {
    if (changeItems(showId, [slideId], (items) => items.filter((_, i) => !indexes.includes(i)))) select([])
}

export function setItemStyles(showId: string, slideId: string, styles: { [index: number]: string }) {
    changeItems(showId, [slideId], (items) => items.map((item, i) => (styles[i] === undefined ? item : { ...item, style: styles[i] })))
}

/** Changes each of these items. Changes with the same "override" right after each other become one step. */
export function changeSlideItems(showId: string, slideId: string, indexes: number[], change: (item: Item) => Item, override = "") {
    const items = get(showsCache)[showId]?.slides?.[slideId]?.items || []
    // nothing to store, such as when a slider is let go where it already is
    if (indexes.every((i) => !items[i] || JSON.stringify(change(clone(items[i]))) === JSON.stringify(items[i]))) return

    changeItems(showId, [slideId], (all) => all.map((item, i) => (indexes.includes(i) ? change(item) : item)), false, override)
}

// WHOLE STYLE

type CopiedStyle = ReturnType<typeof getBoxStyle> & { type?: string }

const getType = (item: Item) => item.type || "text"

// what an item shows, and how it plays, is not its style
const NOT_STYLE = ["style", "mediaType", "loop", "volume", "speed", "fromTime", "toTime", "nowrap", "weather.latitude", "weather.longitude"]
const STYLE_TYPES = ["number", "color", "checkbox", "dropdown", "textarea"]

/** The keys of an item that decide how it looks, such as "fit" and "timer.viewType". */
export function getLookKeys(type: string): string[] {
    const inputs: EditInput[] = Object.values(itemBoxes[type as keyof typeof itemBoxes]?.sections || {}).flatMap((section) => section.inputs.flat())
    // a list that is made while running has the timers or actions to choose from
    const isLook = ({ id, type, values }: EditInput) => !!id && !id.startsWith("CSS") && !NOT_STYLE.includes(id) && STYLE_TYPES.includes(type) && typeof (values as any)?.options !== "string"
    return [...new Set(inputs.filter(isLook).map(({ id }) => id))]
}

function setKey(item: any, id: string, value: any) {
    const [key, subkey] = id.split(".")
    if (!subkey) {
        if (value === undefined) delete item[key]
        else item[key] = clone(value)
        return
    }

    if (value !== undefined) item[key] = { ...(item[key] || {}), [subkey]: clone(value) }
    else if (item[key]) delete item[key][subkey]
}
function getKey(item: any, id: string) {
    const [key, subkey] = id.split(".")
    return subkey ? item?.[key]?.[subkey] : item?.[key]
}

const toText = (styles: { [key: string]: any }) =>
    Object.entries(styles)
        .map(([key, value]) => `${key}: ${value};`)
        .join("")

/** Uses a copied style. What the item shows stays. */
export function applyWholeStyle(oldItem: Item, box: CopiedStyle | undefined, place: CopiedStyle | undefined): Item {
    const item = clone(oldItem)
    const isText = getType(item) === "text"

    if (box) {
        getLookKeys(getType(item)).forEach((id) => setKey(item, id, getKey(box.keys, id)))
        if (box.keys.align) item.align = box.keys.align
    }
    if (box && isText) {
        item.lines?.forEach((line) => {
            if (box.linesAlign) line.align = box.linesAlign
            line.text?.forEach((text) => {
                // the numbers of the verses
                if (text.customType && !text.customType.includes("jw")) return
                text.style = toText(box.style)
            })
        })
    }

    const own = box && !isText ? toText(box.style) : filterItemStyle(oldItem.style, false)
    item.style = own + (place ? toText(place.style) : filterItemStyle(oldItem.style, true))
    delete item.autoFontSize
    return item
}

export function resetWholeStyle(oldItem: Item): Item {
    const item = clone(oldItem)
    if (getType(item) === "text") {
        item.lines?.forEach((line) => line.text?.forEach((text) => (text.style = "")))
        delete item.textFit
        delete item.specialStyle
        delete item.scrolling
    } else getLookKeys(getType(item)).forEach((id) => setKey(item, id, undefined))

    item.style = DEFAULT_ITEM_STYLE
    delete item.autoFontSize
    return item
}

/** The Edit page reads and writes the same two parts, so a style can be used in an overlay too. */
export function copyWholeStyle(items: Item[]) {
    copyPasteEdit.update((a) => {
        const others = Object.fromEntries(Object.entries(a).filter(([key]) => !key.startsWith("text") && key !== "item"))
        items.forEach((item) => {
            const key = `text${getType(item)}`
            others[key] = [...((others[key] as CopiedStyle[]) || []), getBoxStyle(item)]
        })
        return { ...others, item: items.map((item) => ({ ...getItemStyle(item), type: getType(item) })) }
    })
}

export const hasCopiedStyle = (copied: any, items: Item[]) => !!copied.item?.length || items.some((item) => copied[`text${getType(item)}`]?.length)

/** On all slides it's for the items at the same place in the list, or for all items when "indexes" is empty. */
export function pasteWholeStyle(showId: string, slideId: string, indexes: number[], toAllSlides = false) {
    const copied = get(copyPasteEdit)
    const places: CopiedStyle[] = copied.item || []
    const slideIds = toAllSlides ? Object.keys(get(showsCache)[showId]?.slides || {}) : [slideId]

    changeItems(showId, slideIds, (items) => {
        const counts: { [type: string]: number } = {}
        return items.map((item, i) => {
            if (indexes.length && !indexes.includes(i)) return item

            const type = getType(item)
            const position = (counts[type] = (counts[type] ?? -1) + 1)
            const boxes: CopiedStyle[] = copied[`text${type}`] || []
            const samePlaces = places.filter((a) => !a.type || a.type === type)
            // a text should not move to where a picture was on slides that are not seen now
            if (toAllSlides && !boxes.length && !samePlaces.length) return item

            return applyWholeStyle(item, boxes[position] || boxes[0], samePlaces[position] || samePlaces[0] || (toAllSlides ? undefined : places[0]))
        })
    })
}

export function resetWholeStyles(showId: string, slideId: string, indexes: number[]) {
    changeItems(showId, [slideId], (items) => items.map((item, i) => (indexes.includes(i) ? resetWholeStyle(item) : item)))
}
