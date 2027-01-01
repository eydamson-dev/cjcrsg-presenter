import { get } from "svelte/store"
import type { Item, Show } from "../../../types/Show"
import { activeEdit, selected, showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { getLayoutRef, isSlideLocked } from "../helpers/show"
import { getBoxChange, getOpenedStyle, getUndoKey, type CommonChange } from "./commonTools"
import { canChangeTarget, getTargetItems, storeSlideItems, storeTargetItems, type ItemTarget } from "./itemTarget"
import { changeTextItem, isTextItem, type TextChange, type TextSelection } from "./textStyles"

const getSlideId = (target: ItemTarget) => (target.type === "show" ? target.slideId : target.id)

/** Changes the look of some of the text boxes. */
export function changeSlideText(target: ItemTarget, itemIndexes: number[], change: TextChange, selection: TextSelection = null) {
    if (!canChangeTarget(target)) return

    const items = clone(getTargetItems(target))
    itemIndexes.forEach((i) => {
        if (!isTextItem(items[i])) return
        items[i] = changeTextItem(items[i], change, selection)
        // it's measured again
        delete items[i].autoFontSize
    })

    storeTargetItems(target, items, `slide_text_${getSlideId(target)}_${change.key}_${itemIndexes.join()}`)
}

/**
 * Changes the boxes of these items, or of all items when there are no indexes, and of all items on the other selected slides.
 * "opened" has the slides from when the tab was opened, for Size and Reset. A template or overlay is there by its own id.
 */
export function changeSlideBoxes(target: ItemTarget, itemIndexes: number[], change: CommonChange, opened?: Show["slides"]) {
    if (!canChangeTarget(target)) return

    const slideId = getSlideId(target)
    const items = getTargetItems(target)
    const chosen = itemIndexes.length ? itemIndexes.filter((i) => items[i]) : items.map((_item, i) => i)
    if (!chosen.length) return
    const changeBox = getBoxChange(change, items[chosen[0]]?.style)

    const changeBoxes = (id: string, old: Item[]) => {
        const next = clone(old)
        next.forEach((item, i) => {
            if (!item || (id === slideId && !chosen.includes(i))) return
            item.style = changeBox(item.style, getOpenedStyle(opened, id, i))
            // it's measured again
            delete item.autoFontSize
        })
        return next
    }
    const undoKey = getUndoKey(change)
    const getOverride = (ids: string[]) => (undoKey ? `slide_box_${ids.join()}_${undoKey}_${chosen.join()}` : "")

    if (target.type !== "show") {
        storeTargetItems(target, changeBoxes(slideId, items), getOverride([slideId]))
        return
    }

    const { showId } = target
    const slides = get(showsCache)[showId].slides
    const slideIds = [slideId, ...getOtherSelectedSlides(showId, slideId).filter((id) => slides[id] && !isSlideLocked(showId, id))]
    storeSlideItems(showId, Object.fromEntries(slideIds.map((id) => [id, changeBoxes(id, slides[id].items || [])])), getOverride(slideIds))
}

/** A slide can be more than once in the arrangement, but it's only changed once. */
function getOtherSelectedSlides(showId: string, slideId: string): string[] {
    const { id, data } = get(selected)
    if (id !== "slide" || !Array.isArray(data)) return []

    const ref = getLayoutRef(showId)
    const ids = data.filter((a) => a.index !== get(activeEdit).slide && (!a.showId || a.showId === showId)).map(({ index }) => ref[index]?.id)
    return [...new Set<string>(ids)].filter((a) => a && a !== slideId)
}
