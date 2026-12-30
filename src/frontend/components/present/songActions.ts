import { get } from "svelte/store"
import type { Item, Show, Slide } from "../../../types/Show"
import { groups, showsCache } from "../../stores"
import { translateText } from "../../utils/language"
import { getItemText } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { getGlobalGroup, isSlideLocked } from "../helpers/show"
import { getFormattedShow } from "../show/formatTextEditor"
import { setLinesPerSlide } from "../show/lyrics/lyricsText"
import { toggleShowLock } from "../show/showOptions"
import { getBoxChange, getOpenedStyle, getUndoKey, type CommonChange } from "./commonTools"
import { keepSongBackground } from "./slideBackgrounds"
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

    // a new part gets the color that was chosen for the whole song
    const oldSettings = Object.values(oldShow.slides || {}).map((slide) => slide?.settings)
    const color = oldSettings[0]?.color
    if (color && oldSettings.every((settings) => settings?.ownBackground && settings.color === color)) {
        Object.entries(show.slides).forEach(([id, slide]) => {
            if (!oldShow.slides[id]) slide.settings = { ...slide.settings, color, ownBackground: true }
        })
    }

    // the part that had the background of the whole song might not be the first one anymore
    const layoutId = show.layouts[oldShow.settings?.activeLayout] ? oldShow.settings.activeLayout : Object.keys(show.layouts)[0]
    show.layouts[layoutId].slides = keepSongBackground(oldShow.layouts[layoutId].slides, show.layouts[layoutId].slides, oldShow.slides, show.slides, oldShow.media)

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

function changeSlides(showId: string, change: (slide: Slide, id: string) => void) {
    const slides = clone(get(showsCache)[showId]?.slides || {})
    Object.entries(slides).forEach(([id, slide]) => slide && !isSlideLocked(showId, id) && change(slide, id))
    return slides
}

export const changeSongStyle = (showId: string, change: TextChange) => changeSongText(showId, (item) => changeTextItem(item, change), `song_style_${change.key}`)
export const changeSongWithTool = (showId: string, change: ToolChange, defaultStyle: string) => changeSongText(showId, (item) => changeItemWithTool(item, change, defaultStyle), `song_tool_${change.id}_${change.key || ""}`)

/** The box that the tools show the values of: the first one that can be changed. */
export function getSongBox(showId: string, _updater?: Show): Item | undefined {
    const show = get(showsCache)[showId]
    const layoutSlides = show?.layouts?.[show.settings?.activeLayout]?.slides || []
    const slideIds = [...layoutSlides.map(({ id }) => id), ...Object.keys(show?.slides || {})].filter((id) => !isSlideLocked(showId, id))
    const items = slideIds.flatMap((id) => show.slides[id]?.items || []).filter(isTextItem)
    return items.find((item) => getItemText(item).trim()) || items[0]
}

/** Changes the box around the words, on every slide. "opened" has the slides from when the tab was opened, for Size and Reset. */
export function changeSongBox(showId: string, change: CommonChange, opened?: Show["slides"]) {
    const first = getSongBox(showId)
    if (!first || get(showsCache)[showId].locked) return

    const changeBox = getBoxChange(change, first.style)
    const undoKey = getUndoKey(change)
    changeSongText(showId, (item, slideId, i) => ({ ...item, style: changeBox(item.style, getOpenedStyle(opened, slideId, i)) }), undoKey && `song_box_${undoKey}`)
}

function changeSongText(showId: string, change: (item: Item, slideId: string, index: number) => Item, override: string) {
    const show = get(showsCache)[showId]
    if (!show) return

    const slides = changeSlides(showId, (slide, slideId) => {
        slide.items = (slide.items || []).map((item, i) => {
            if (!isTextItem(item)) return item
            const newItem = change(item, slideId, i)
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

    const layouts = clone(show.layouts)
    layouts[layoutId].slides = keepSongBackground(oldSlides, slides, show.slides, show.slides, show.media)
    storeShow(showId, { layouts })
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
