import { get, writable } from "svelte/store"
import type { LayoutRef, Show } from "../../../types/Show"
import { outLocked, outputs, showsCache } from "../../stores"
import { slideHasAction } from "../actions/actions"
import { getSlideText } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { getAllActiveOutputs, refreshOut } from "../helpers/output"
import { updateOut } from "../helpers/showActions"
import { _show } from "../helpers/shows"
import { clearBackground } from "../output/clear"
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

/** The outputs that show a slide that has been edited since. */
export const editedOutputs = writable<string[]>([])

let started = false
/** Keeps track of what is on screen for as long as the app is open. */
export function startLiveState() {
    if (started) return
    started = true

    outputs.subscribe(scheduleUpdate)
    showsCache.subscribe(scheduleUpdate)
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
        if (getContent(show, ref, newIndex) !== current.content || getBackground(show, ref, newIndex) !== current.background) edited.push(outputId)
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

    if (edited.join() !== get(editedOutputs).join()) editedOutputs.set(edited)
}

const getRef = (showId: string, layoutId: string): LayoutRef[] => _show(showId).layouts([layoutId]).ref()[0] || []

function getContent(show: Show, ref: LayoutRef[], index: number) {
    const slide = clone(show.slides[ref[index]?.id])
    // the measured font size is stored whenever the slide is drawn
    slide?.items?.forEach((item) => delete item.autoFontSize)

    const { overlays, filter, filterEnabled } = ref[index]?.data || {}
    return JSON.stringify({ items: slide?.items, color: slide?.settings?.color, overlays, filter, filterEnabled })
}

/** The background of a slide continues on the next slides, until there is a new one. */
function getBackground(show: Show, ref: LayoutRef[], index: number) {
    const ownBackground = show.slides[ref[index]?.id]?.settings?.backgroundImage
    if (ownBackground && !ref[index]?.data?.background) return ownBackground

    let mediaId = ""
    ref.slice(0, index + 1).forEach(({ data }) => {
        if (data.disabled) return
        if (slideHasAction(data.actions, "clear_background")) mediaId = ""
        else if (data.background) mediaId = data.background
    })
    const media = show.media?.[mediaId]
    return media?.path || media?.id || ""
}

/** Puts the edited version of the slide on screen. */
export function updateScreen() {
    if (get(outLocked)) return

    const active = getAllActiveOutputs().map(({ id }) => id)
    const outputIds = get(editedOutputs).filter((id) => active.includes(id) && shown[id])
    if (!outputIds.length) return

    outputIds.forEach((outputId) => {
        const { showId, layoutId, index, background } = shown[outputId]
        const ref = getRef(showId, layoutId)
        const newBackground = getBackground(get(showsCache)[showId], ref, index)
        if (newBackground === background) return

        if (!newBackground) {
            clearBackground(outputId)
            return
        }

        // only the background, so the actions of the slide don't start again
        const backgroundRef = ref.map((slide, i) => (i === index ? { ...slide, data: { id: slide.id, background: slide.data.background } } : slide))
        updateOut(showId, index, backgroundRef, true, outputId)
    })

    refreshOut(outputIds)
}
