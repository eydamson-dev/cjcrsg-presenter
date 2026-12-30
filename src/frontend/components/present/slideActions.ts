import { get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { activeEdit, selected, showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { getLayoutRef, isSlideLocked } from "../helpers/show"
import { getBoxChange, getOpenedStyle, getUndoKey, type CommonChange } from "./commonTools"
import { storeShow } from "./storeShow"
import { changeTextItem, isTextItem, type TextChange, type TextSelection } from "./textStyles"

/** Changes the look of some of the text boxes on a slide. */
export function changeSlideText(showId: string, slideId: string, itemIndexes: number[], change: TextChange, selection: TextSelection = null) {
    const show = get(showsCache)[showId]
    if (!show?.slides?.[slideId]) return

    const slides = clone(show.slides)
    const slide = slides[slideId]
    itemIndexes.forEach((i) => {
        if (!isTextItem(slide.items[i])) return
        slide.items[i] = changeTextItem(slide.items[i], change, selection)
        // it's measured again
        delete slide.items[i].autoFontSize
    })
    if (slide.settings?.template) delete slide.settings.template

    // a template would change the look back the next time the show is opened
    const settings = { ...clone(show.settings), template: null }
    storeShow(showId, { slides, settings }, `slide_text_${slideId}_${change.key}_${itemIndexes.join()}`)
}

/**
 * Changes the boxes of these items, or of all items when there are no indexes, and of all items on the other selected slides.
 * "opened" has the slides from when the tab was opened, for Size and Reset.
 */
export function changeSlideBoxes(showId: string, slideId: string, itemIndexes: number[], change: CommonChange, opened?: Show["slides"]) {
    const show = get(showsCache)[showId]
    if (!show?.slides?.[slideId] || show.locked || isSlideLocked(showId, slideId)) return

    const slides = clone(show.slides)
    const items = slides[slideId].items || []
    const chosen = itemIndexes.length ? itemIndexes.filter((i) => items[i]) : items.map((_item, i) => i)
    if (!chosen.length) return
    const changeBox = getBoxChange(change, items[chosen[0]]?.style)

    const slideIds = [slideId, ...getOtherSelectedSlides(showId, slideId).filter((id) => slides[id] && !isSlideLocked(showId, id))]
    slideIds.forEach((id) => {
        const slide = slides[id]
        slide.items?.forEach((item, i) => {
            if (!item || (id === slideId && !chosen.includes(i))) return
            item.style = changeBox(item.style, getOpenedStyle(opened, id, i))
            // it's measured again
            delete item.autoFontSize
        })
        if (slide.settings?.template) delete slide.settings.template
    })

    // a template would change the box back the next time the show is opened
    const settings = { ...clone(show.settings), template: null }
    const undoKey = getUndoKey(change)
    storeShow(showId, { slides, settings }, undoKey && `slide_box_${slideIds.join()}_${undoKey}_${chosen.join()}`)
}

/** A slide can be more than once in the arrangement, but it's only changed once. */
function getOtherSelectedSlides(showId: string, slideId: string): string[] {
    const { id, data } = get(selected)
    if (id !== "slide" || !Array.isArray(data)) return []

    const ref = getLayoutRef(showId)
    const ids = data.filter((a) => a.index !== get(activeEdit).slide && (!a.showId || a.showId === showId)).map(({ index }) => ref[index]?.id)
    return [...new Set<string>(ids)].filter((a) => a && a !== slideId)
}
