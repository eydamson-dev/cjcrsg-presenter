import { get, writable } from "svelte/store"
import type { Output } from "../../../types/Output"
import type { Item, LayoutRef, Show, SlideData } from "../../../types/Show"
import { outLocked, outputs, overlays, showsCache } from "../../stores"
import { slideHasAction } from "../actions/actions"
import { getLiveVerses, showScreen } from "../bible/showVerses"
import { getSlideText } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { getAllActiveOutputs, refreshOut } from "../helpers/output"
import { updateOut } from "../helpers/showActions"
import { _show } from "../helpers/shows"
import { clearBackground } from "../output/clear"
import { forgetHidden, getHeldOn, heldMedia, heldPlaying, heldScripture, heldTemplates, heldTimers, isHeldTemplate, releaseHeld } from "./heldEdits"
import { findMovedIndex, type LiveRow } from "./liveRows"

// The screen keeps showing a slide the way it was when it was put there, even if it is edited afterwards.
// This remembers what each output is showing, so the app can offer to update it.

interface Shown {
    key: string
    showId: string
    layoutId: string
    index: number
    rows: LiveRow[]
    content: string
    background: string
}

const shown: { [outputId: string]: Shown } = {}

// an output draws its overlays again when another one is added or removed, or when it's refreshed
const shownOverlays: { [outputId: string]: { key: string; content: string } } = {}

/** The outputs that show a slide, overlay, file, timer or template that has been edited since. */
export const editedOutputs = writable<string[]>([])
// the ones that have to be drawn again to show it
let changedOutputs: string[] = []

let started = false
/** Keeps track of what is on screen for as long as the app is open. */
export function startLiveState() {
    if (started) return
    started = true

    outputs.subscribe(scheduleUpdate)
    showsCache.subscribe(scheduleUpdate)
    overlays.subscribe(scheduleUpdate)
    heldMedia.subscribe(scheduleUpdate)
    heldTimers.subscribe(scheduleUpdate)
    heldPlaying.subscribe(scheduleUpdate)
    heldTemplates.subscribe(scheduleUpdate)
    heldScripture.subscribe(scheduleUpdate)
}

let scheduled = false
function scheduleUpdate() {
    if (scheduled) return
    scheduled = true
    // wait until all the changes of one action are done
    setTimeout(() => {
        scheduled = false
        updateLiveState()
    })
}

function updateLiveState() {
    const edited: string[] = []
    const moved: { [outputId: string]: number } = {}

    Object.entries(get(outputs)).forEach(([outputId, output]) => {
        if (hasEditedOverlays(outputId, output)) edited.push(outputId)

        const slide = output.out?.slide
        const show = slide?.layout && !slide.type ? get(showsCache)[slide.id] : null
        const ref = show ? getRef(slide!.id, slide!.layout!) : []
        if (!show || !ref.length || slide?.index === undefined || output.stageOutput) {
            delete shown[outputId]
            return
        }

        const { index: outIndex, silentIndexUpdate, ...slideKey } = slide
        const key = JSON.stringify({ ...slideKey, refresh: output.out?.refresh || 0 })
        const rows = ref.map(({ id }) => ({ id, text: getSlideText(show.slides[id]) }))

        const current = shown[outputId]
        if (current?.key !== key || (outIndex !== current.index && !silentIndexUpdate)) {
            // a slide is put on screen
            shown[outputId] = { key, showId: slide.id, layoutId: slide.layout!, index: outIndex, rows, content: getContent(show, ref, outIndex), background: getBackground(show, ref, outIndex) }
            return
        }

        const newIndex = JSON.stringify(rows) === JSON.stringify(current.rows) ? outIndex : findMovedIndex(current.rows, rows, current.index)
        if (newIndex < 0) return
        if (newIndex !== outIndex) moved[outputId] = newIndex

        current.index = newIndex
        current.rows = rows
        if (getContent(show, ref, newIndex) !== current.content || getBackground(show, ref, newIndex) !== current.background) {
            if (!edited.includes(outputId)) edited.push(outputId)
        }
    })

    if (Object.keys(moved).length) {
        outputs.update((a) => {
            Object.entries(moved).forEach(([outputId, index]) => {
                const slide = a[outputId]?.out?.slide
                if (slide) a[outputId].out!.slide = { ...slide, index, silentIndexUpdate: true }
            })
            return a
        })
    }

    changedOutputs = edited
    const waiting = Object.keys(get(outputs)).filter((id) => edited.includes(id) || getHeldOn(id).length)
    if (waiting.join() !== get(editedOutputs).join()) editedOutputs.set(waiting)

    forgetHidden()
}

function hasEditedOverlays(outputId: string, { out, stageOutput }: Output) {
    const ids = [...new Set([...(out?.scene?.overlays || []), ...(out?.overlays || [])])]
    if (!ids.length || stageOutput) {
        delete shownOverlays[outputId]
        return false
    }

    const key = JSON.stringify([ids, out?.refresh || 0])
    const content = JSON.stringify(ids.map((id) => get(overlays)[id]?.items?.map((item) => ({ ...item, autoFontSize: undefined }))))
    if (shownOverlays[outputId]?.key !== key) shownOverlays[outputId] = { key, content }

    return shownOverlays[outputId].content !== content
}

/** The items on an output the way they were when they were put there. */
export function getShownItems(outputId: string): Item[] {
    const slideItems: Item[] = JSON.parse(shown[outputId]?.content || "{}").items || []
    const overlayItems: (Item[] | null)[] = JSON.parse(shownOverlays[outputId]?.content || "[]")
    return [...slideItems, ...overlayItems.flatMap((items) => items || [])]
}

const getRef = (showId: string, layoutId: string): LayoutRef[] => _show(showId).layouts([layoutId]).ref()[0] || []

function getContent(show: Show, ref: LayoutRef[], index: number) {
    const slide = clone(show.slides[ref[index]?.id])
    // the measured font size is stored whenever the slide is drawn
    slide?.items?.forEach((item) => delete item.autoFontSize)

    // "filterEnabled" is only in old files (pre 1.4.4)
    const { overlays, filter, filterEnabled } = (ref[index]?.data || {}) as Partial<SlideData> & { filterEnabled?: string[] }
    return JSON.stringify({ items: slide?.items, color: slide?.settings?.color, overlays, filter, filterEnabled })
}

/** The background of a slide and how it looks. It continues on the next slides, until there is a new one. */
function getBackground(show: Show, ref: LayoutRef[], index: number) {
    const ownBackground = show.slides[ref[index]?.id]?.settings?.backgroundImage
    if (ownBackground && !ref[index]?.data?.background) return ownBackground

    let mediaId = ""
    ref.slice(0, index + 1).forEach(({ data }) => {
        if (data.disabled) return
        if (slideHasAction(data.actions, "clear_background")) mediaId = ""
        else if (data.background) mediaId = data.background
    })
    // its own is shown, also on a slide that is turned off
    const media = show.media?.[ref[index]?.data?.background || mediaId]
    const path = media?.path || media?.id || ""
    return path && (media.style || media.loop === false) ? path + JSON.stringify([media.style, media.loop]) : path
}

/** Puts the edited version of the slide, overlays, files, timers and templates on screen. */
export function updateScreen() {
    if (get(outLocked)) return

    const active = getAllActiveOutputs().map(({ id }) => id)
    const outputIds = get(editedOutputs).filter((id) => active.includes(id))
    if (!outputIds.length) return

    const templateIds = outputIds.filter((id) => getHeldOn(id).some(isHeldTemplate))
    const hasVerses = templateIds.some((id) => get(outputs)[id].out?.slide?.id === "temp")
    const live = hasVerses ? getLiveVerses(get(outputs)) : null

    // the look of verses is part of what is put on the screen. That also releases the templates, so they still wait if it fails
    releaseHeld(outputIds.flatMap(getHeldOn).filter((id) => !live || !isHeldTemplate(id)))
    if (live) void showVersesAgain(live.index)

    // a file or timer is changed where it is, so a video in the slide does not start again for it
    const changedIds = outputIds.filter((id) => changedOutputs.includes(id) || (!live && templateIds.includes(id)))
    if (!changedIds.length) return

    changedIds.forEach((outputId) => {
        if (!shown[outputId]) return

        showNewBackground(outputId)
    })

    refreshOut(changedIds)
}

/** Shows the verses from the Bible page the way they look now: the same verses, the same screen. */
export async function showVersesAgain(index: number) {
    const outputIds = getAllActiveOutputs().map(({ id }) => id)
    const getSlides = () => outputIds.map((id) => JSON.stringify(get(outputs)[id]?.out?.slide))

    const before = getSlides()
    if (!(await showScreen(index))) return

    // an output with its own template can get exactly the same, and only looks at its template when it's drawn again
    const after = getSlides()
    const unchanged = outputIds.filter((_, i) => after[i] && after[i] === before[i])
    if (unchanged.length) refreshOut(unchanged)
}

/** For a background that was just chosen for this show. It is put on screen, and nothing else is. Returns the outputs that show the show. */
export function updateShownBackground(showId: string) {
    if (get(outLocked)) return []

    const outputIds = getAllActiveOutputs()
        .map(({ id }) => id)
        .filter((id) => shown[id]?.showId === showId)
    outputIds.forEach((id) => showNewBackground(id, true))
    return outputIds
}

/** Puts the background of the slide on screen the way it is now. A chosen one is also put back after it was cleared. */
function showNewBackground(outputId: string, isChosen = false) {
    const current = shown[outputId]
    const { showId, layoutId, index } = current
    const ref = getRef(showId, layoutId)
    const newBackground = getBackground(get(showsCache)[showId], ref, index)
    if (!isChosen && newBackground === current.background) return

    // it's on screen now, so "Update screen" is not needed for it
    current.background = newBackground
    if (!newBackground) {
        clearBackground(outputId)
        return
    }

    // only the background, so the actions of the slide don't start again
    const backgroundRef = ref.map((slide, i) => (i === index ? { ...slide, data: { id: slide.id, background: slide.data.background } } : slide))
    updateOut(showId, index, backgroundRef, true, outputId, 10, true)
}
