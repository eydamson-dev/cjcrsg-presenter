import { get } from "svelte/store"
import { uid } from "uid"
import type { LayoutRef, Media, SlideData } from "../../../types/Show"
import { showsCache } from "../../stores"
import { addSlideAction, slideHasAction } from "../actions/actions"
import { clone } from "../helpers/array"
import { getExtension, getFileName, getMediaType, removeExtension } from "../helpers/media"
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

export function setSlideColor(showId: string, slideId: string, color: string) {
    const slides = clone(get(showsCache)[showId]?.slides || {})
    if (!slides[slideId]) return

    slides[slideId].settings = { ...slides[slideId].settings, color }
    storeShow(showId, { slides }, `slide_color_${slideId}`)
}

/** The data of a slide in the arrangement. The data of a child slide is stored in its parent. */
function getSlideData(layoutSlides: SlideData[], ref: LayoutRef): SlideData | null {
    if (ref.type !== "child" || !ref.parent) return layoutSlides[ref.index] || null

    const parent = layoutSlides[ref.parent.index]
    if (!parent) return null
    if (!parent.children) parent.children = {}
    if (!parent.children[ref.id]) parent.children[ref.id] = {}
    return parent.children[ref.id]
}

/** It continues on the next slides, until one of them has another background. */
export function setSlideBackground(showId: string, ref: LayoutRef, path: string) {
    const show = get(showsCache)[showId]
    const layoutId = show?.settings?.activeLayout
    if (!show?.layouts?.[layoutId]) return

    const layouts = clone(show.layouts)
    const data = getSlideData(layouts[layoutId].slides, ref)
    if (!data) return

    const media = clone(show.media || {})
    data.background = addMedia(media, path)
    if (slideHasAction(data.actions, "clear_background")) data.actions.slideActions = data.actions.slideActions.filter((action: any) => !action.triggers?.includes("clear_background"))

    storeShow(showId, { layouts, media })
}

/** Removes the background of this slide, also if it continues from an earlier slide. */
export function removeSlideBackground(showId: string, refs: LayoutRef[], index: number) {
    const show = get(showsCache)[showId]
    const layoutId = show?.settings?.activeLayout
    const ref = refs[index]
    if (!show?.layouts?.[layoutId] || !ref) return

    if (!ref.data?.background && !show.slides[ref.id]?.settings?.backgroundImage) {
        addSlideAction(index, "clear_background")
        return
    }

    const layouts = clone(show.layouts)
    const data = getSlideData(layouts[layoutId].slides, ref)
    if (data) delete data.background

    const slides = clone(show.slides)
    if (slides[ref.id]?.settings?.backgroundImage) delete slides[ref.id].settings.backgroundImage

    storeShow(showId, { layouts, slides })
}

/** Returns the id of the media, and adds it if the show doesn't have it yet. */
export function addMedia(media: { [id: string]: Media }, path: string) {
    const existing = Object.keys(media).find((id) => media[id]?.path === path)
    if (existing) return existing

    const mediaId = uid(5)
    media[mediaId] = { name: removeExtension(getFileName(path)), path, type: getMediaType(getExtension(path)) } as Media
    return mediaId
}
