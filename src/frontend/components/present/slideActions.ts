import { get } from "svelte/store"
import { showsCache } from "../../stores"
import { clone } from "../helpers/array"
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
