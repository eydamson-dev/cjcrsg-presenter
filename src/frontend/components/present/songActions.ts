import { get } from "svelte/store"
import type { Item, Show, Slide } from "../../../types/Show"
import { groups, showsCache } from "../../stores"
import { translateText } from "../../utils/language"
import { getItemText } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { getGlobalGroup } from "../helpers/show"
import { getFormattedShow } from "../show/formatTextEditor"
import { setLinesPerSlide } from "../show/lyrics/lyricsText"
import { toggleShowLock } from "../show/showOptions"
import { addMedia } from "./slideActions"
import { cleanUpLyrics, getNameLines, readPage, writePage, writeSong, type SongPage } from "./songPage"
import { storeShow } from "./storeShow"
import { changeTextItem, isTextItem, type TextChange } from "./textStyles"
import { changeItemWithTool, type ToolChange } from "./textTools"

/** The name of a part without any name */
const NO_NAME = "—"

/** Names like "Verse" and "Chorus", also in the language of the app. */
export function isPartName(name: string) {
    if (name === NO_NAME) return true
    if (!name || name.length > 40) return false
    const lowerCaseName = name.toLowerCase()
    return Object.entries(get(groups)).some(([id, group]) => [group.name, id.replaceAll("_", " "), group.default ? translateText(`groups.${group.name}`) : ""].some((a) => a && a.toLowerCase() === lowerCaseName)) || !!get(groups)[getGlobalGroup(name)]
}

const DEFAULT_TEXT_STYLE = "font-size: 100px;"

export function getFirstTextItem(show: Show | undefined): Item | undefined {
    const layoutSlides = show?.layouts?.[show.settings?.activeLayout]?.slides || []
    const slides = [...layoutSlides.map(({ id }) => show?.slides[id]), ...Object.values(show?.slides || {})]
    return slides.flatMap((slide) => slide?.items || []).find((item) => isTextItem(item) && getItemText(item).trim())
}

/** Makes the slides from the lyrics. New slides get the same look as the rest of the song. */
function setSongText(showId: string, songText: string, override = "", originalShow: Show | null = null) {
    const oldShow = originalShow || get(showsCache)[showId]
    const show = getFormattedShow(songText, showId, 0, oldShow)
    if (!oldShow || !show) return

    const model = getFirstTextItem(oldShow)
    const modelStyle = model?.lines?.[0]?.text?.find((text) => !text.customType)?.style
    if (model && modelStyle) {
        Object.entries(show.slides).forEach(([id, slide]) => {
            if (oldShow.slides[id]) return
            slide.items?.forEach((item) => {
                if (!isTextItem(item) || !item.lines?.every((line) => line.text?.every((text) => !text.style || text.style === DEFAULT_TEXT_STYLE))) return
                if (item.lines.some((line) => line.align) || item.align) return

                if (slide.items.filter(isTextItem).length === 1) item.style = model.style
                item.align = model.align
                if (model.textFit) item.textFit = model.textFit
                if (model.specialStyle) item.specialStyle = clone(model.specialStyle)
                item.lines?.forEach((line) => {
                    line.align = model.lines?.[0]?.align || ""
                    line.text?.forEach((text) => (text.style = modelStyle))
                })
            })
        })
    }

    storeShow(showId, { slides: show.slides, layouts: show.layouts }, override)
}

/** Stores the page after it was changed. "original" is the song before anything was typed, so nothing is lost while a word is half finished. */
export function setSongPage(showId: string, pageText: string, original: { song: SongPage; show: Show }, sessionId: string) {
    setSongText(showId, writeSong(readPage(pageText, original.song, isPartName)), `lyrics_text_${sessionId}`, original.show)
}

export function changeLinesPerSlide(showId: string, song: SongPage, lines: number) {
    setSongText(showId, setLinesPerSlide(writeSong(song), lines))
}

/** Returns false if there was nothing to clean up. */
export function cleanUpSong(showId: string, song: SongPage) {
    const pageText = writePage(song, isPartName)
    const cleaned = cleanUpLyrics(pageText)
    if (cleaned === pageText) return false

    setSongText(showId, writeSong(readPage(cleaned, song, isPartName)))
    return true
}

function changeSlides(showId: string, change: (slide: Slide) => void) {
    const slides = clone(get(showsCache)[showId]?.slides || {})
    Object.values(slides).forEach((slide) => slide && !slide.locked && change(slide))
    return slides
}

export const changeSongStyle = (showId: string, change: TextChange) => changeSongText(showId, (item) => changeTextItem(item, change), `song_style_${change.key}`)
export const changeSongWithTool = (showId: string, change: ToolChange, defaultStyle: string) => changeSongText(showId, (item) => changeItemWithTool(item, change, defaultStyle), `song_tool_${change.id}_${change.key || ""}`)

function changeSongText(showId: string, change: (item: Item) => Item, override: string) {
    const show = get(showsCache)[showId]
    if (!show) return

    const slides = changeSlides(showId, (slide) => {
        slide.items = (slide.items || []).map((item) => {
            if (!isTextItem(item)) return item
            const newItem = change(item)
            // it's measured again
            delete newItem.autoFontSize
            return newItem
        })
        if (slide.settings?.template) delete slide.settings.template
    })

    // a template would change the style back the next time the song is opened
    const settings = { ...clone(show.settings), template: null }
    storeShow(showId, { slides, settings }, override)
}

export function changeSongWords(showId: string, change: (text: string) => string) {
    const slides = changeSlides(showId, (slide) => {
        slide.items?.forEach((item) => item.lines?.forEach((line) => line.text?.forEach((text) => typeof text?.value === "string" && (text.value = change(text.value)))))
    })
    storeShow(showId, { slides })
}

/** Changes the order the parts are sung in. */
export function setSongOrder(showId: string, layoutSlides: Show["layouts"][string]["slides"]) {
    const show = get(showsCache)[showId]
    const layoutId = show?.settings?.activeLayout
    if (!show?.layouts?.[layoutId]) return

    const oldSlides = show.layouts[layoutId].slides
    const slides = clone(layoutSlides)

    // the background of the song is on its first slide
    const background = oldSlides[0]?.background
    if (background && slides[0] && !oldSlides.slice(1).some((slide) => slide.background)) {
        slides.forEach((slide) => delete slide.background)
        slides[0].background = background
    }

    const layouts = clone(show.layouts)
    layouts[layoutId].slides = slides
    storeShow(showId, { layouts })
}

/** Uses one picture or video for the whole song. Without any path the background is removed. */
export function setSongBackground(showId: string, path: string) {
    const show = get(showsCache)[showId]
    const layoutId = show?.settings?.activeLayout
    if (!show?.layouts?.[layoutId]?.slides?.length) return

    const layouts = clone(show.layouts)
    const { slides } = layouts[layoutId]
    slides.forEach((slide) => {
        delete slide.background
        Object.values(slide.children || {}).forEach((child: any) => delete child?.background)
    })

    const media = clone(show.media || {})
    if (path) {
        // it continues on the next slides
        const firstSlide = slides.find((slide) => !slide.disabled) || slides[0]
        firstSlide.background = addMedia(media, path)
    }

    storeShow(showId, { layouts, media })
}

export function setSongColor(showId: string, color: string) {
    const slides = changeSlides(showId, (slide) => (slide.settings = { ...slide.settings, color }))
    storeShow(showId, { slides }, "song_color")
}

/** Allows changes again, also in the parts that are locked by themselves. */
export function unlockSong(showId: string) {
    const show = get(showsCache)[showId]
    if (!show) return
    if (show.locked) toggleShowLock(showId)

    if (!Object.values(show.slides || {}).some((slide) => slide?.locked)) return
    const slides = clone(show.slides)
    Object.values(slides).forEach((slide) => delete slide.locked)
    storeShow(showId, { slides })
}

/** Writes out every part of a new song, so "Chorus" on a line of its own is the same chorus again. */
export function writeOutParts(text: string) {
    if (!getNameLines(text, isPartName).some(Boolean)) return text
    return writeSong(readPage(text, { parts: [], order: [] }, isPartName))
}
