import { get } from "svelte/store"
import type { Show, ShowGroups, SlideData } from "../../../types/Show"
import { categories, showsCache, templates } from "../../stores"
import { history } from "../helpers/history"
import { _show } from "../helpers/shows"

// What needs to be done with a show when it is opened

/** Removes backgrounds that don't exist anymore. */
export function fixBrokenMedia(showId: string) {
    // this is called while the page is drawn, and a change then leaves the right side half updated (Svelte 3)
    setTimeout(() => removeBrokenMedia(showId))
}

function removeBrokenMedia(showId: string) {
    const show = get(showsCache)[showId]
    if (!show) return

    const slides = Object.values(show.layouts || {}).flatMap((layout) => (Array.isArray(layout.slides) ? layout.slides : []))
    const broken = slides.filter((slide) => slide?.background && !show.media[slide.background])
    if (!broken.length) return

    broken.forEach((slide) => delete slide.background)
    showsCache.update((a) => a)
}

/** Changes when slides are added, or when a slide or group gets another template. */
export function getTemplateSignature(show: Show | undefined, layoutSlides: SlideData[], allGroups: ShowGroups) {
    return layoutSlides
        .map((layoutSlide) => {
            const slide = show?.slides?.[layoutSlide.id]
            const groupTemplate = slide?.globalGroup && allGroups[slide.globalGroup]?.template
            return slide?.settings?.template || groupTemplate || ""
        })
        .join("|")
}

/** Updates the open show by its template. */
export function applyShowTemplate(show: Show | undefined) {
    let currentTemplate = show?.settings?.template || ""
    let createItems = false

    // override with category template if any
    const categoryTemplate = get(categories)[show?.category || ""]?.template || ""
    if (categoryTemplate && get(templates)[categoryTemplate]) {
        currentTemplate = categoryTemplate
        createItems = true
    }

    history({ id: "TEMPLATE", save: false, newData: { id: currentTemplate, data: { createItems } }, location: { page: "show" } })
}

/** Writes the words from the settings, like names of God, with the chosen capital letters. */
export function capitalizeWords(showId: string, words: string) {
    // keep letters and spaces
    // const regEx = /[^a-zA-Z\s]+/

    let capitalized = false
    const slides = _show(showId).get("slides") || {}
    Object.keys(slides).forEach((slideId) => {
        const slide = slides[slideId]
        if (!Array.isArray(slide?.items)) return

        slide.items.forEach((item) => {
            if (!Array.isArray(item?.lines)) return

            item.lines.forEach((line) => {
                if (!Array.isArray(line?.text)) return

                line.text.forEach((text) => {
                    const newValue = capitalize(text.value)
                    if (text.value !== newValue) capitalized = true
                    text.value = newValue
                })
            })
        })
    })

    if (!capitalized) return

    showsCache.update((a) => {
        a[showId].slides = slides
        return a
    })

    function capitalize(value: string) {
        words.split(",").forEach((word) => {
            const newWord = word.trim()
            if (!newWord.length) return

            // match whole words, respecting Unicode letters (accented characters)
            const regEx = new RegExp(`(?<!\\p{L})${newWord.toLowerCase()}(?!\\p{L})`, "giu")
            value = value.replace(regEx, (match) => {
                // always capitalize: newWord.charAt(0).toUpperCase() + newWord.slice(1)
                // use the input case styling (meaning all uppercase/lowercase also works)
                // but don't change anything if the text is already fully uppercase
                return match === match.toUpperCase() ? match : newWord
            })
        })

        return value
    }
}
