import { get, writable } from "svelte/store"
import type { Output } from "../../../types/Output"
import type { Item, LayoutRef, Show, SlideData, Template } from "../../../types/Show"
import { outLocked, outputs, overlays, scriptureSettings, showsCache, styles, templates } from "../../stores"
import { slideHasAction } from "../actions/actions"
import { getLiveVerses, showVersesInPlace } from "../bible/showVerses"
import { getSlideText } from "../edit/scripts/textStyle"
import { editOut, getAllActiveOutputs, getStyleTemplate } from "../helpers/output"
import { updateOut } from "../helpers/showActions"
import { _show } from "../helpers/shows"
import { clearBackground } from "../output/clear"
import { forgetHidden, getHeldOn, getVerseTemplates, heldMedia, heldPlaying, heldScripture, heldTemplates, heldTimers, isHeldTemplate, releaseHeld, shownTemplates } from "./heldEdits"
import { findMovedIndex, type LiveRow } from "./liveRows"

// An output keeps showing a slide the way it was when it was put there, until it is told to read it again.
// This remembers what each output is showing, and updates it when that was edited. While the outputs are locked it waits.

interface Shown {
    key: string
    showId: string
    layoutId: string
    index: number
    rows: LiveRow[]
    content: string
    background: ShownBackground
}

interface ShownBackground {
    path: string
    look: string
}

const shown: { [outputId: string]: Shown } = {}

// an output draws its overlays again when another one is added or removed, or when it's refreshed
const shownOverlays: { [outputId: string]: { key: string; content: string } } = {}

// the verses from the Bible page are made with these templates and settings
const shownVerses: { [outputId: string]: { key: string; templateIds: string[]; look: string } } = {}

/** The outputs that show a slide, overlay, file, timer or template that has been edited since. It is empty again when they are updated. */
export const editedOutputs = writable<string[]>([])
// the ones that have to be drawn again to show it
let changedOutputs: string[] = []
// the ones with verses that have to be made again
let changedVerses: string[] = []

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
    templates.subscribe(scheduleUpdate)
    scriptureSettings.subscribe(scheduleUpdate)
    outLocked.subscribe(() => {
        triedLook = ""
        scheduleUpdate()
    })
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
    const editedVerses: string[] = []
    const moved: { [outputId: string]: number } = {}

    Object.entries(get(outputs)).forEach(([outputId, output]) => {
        if (hasEditedOverlays(outputId, output)) edited.push(outputId)
        if (hasEditedVerses(outputId, output)) editedVerses.push(outputId)

        const slide = output.out?.slide
        const show = slide?.layout && !slide.type ? get(showsCache)[slide.id] : null
        const ref = show ? getRef(slide!.id, slide!.layout!) : []
        if (!show || !ref.length || slide?.index === undefined || output.stageOutput) {
            delete shown[outputId]
            return
        }

        const { index: outIndex, silentIndexUpdate, ...slideKey } = slide
        const key = JSON.stringify({ ...slideKey, refresh: output.out?.refresh || 0, edited: output.out?.edited || 0 })
        const rows = ref.map(({ id }) => ({ id, text: getSlideText(show.slides[id]) }))

        const template = getOutputTemplate(output)
        const current = shown[outputId]
        if (current?.key !== key || (outIndex !== current.index && !silentIndexUpdate)) {
            // a slide is put on screen
            shown[outputId] = { key, showId: slide.id, layoutId: slide.layout!, index: outIndex, rows, content: getContent(show, ref, outIndex, template), background: getBackground(show, ref, outIndex) }
            return
        }

        const newIndex = JSON.stringify(rows) === JSON.stringify(current.rows) ? outIndex : findMovedIndex(current.rows, rows, current.index)
        if (newIndex < 0) return
        if (newIndex !== outIndex) moved[outputId] = newIndex

        current.index = newIndex
        current.rows = rows
        if (getContent(show, ref, newIndex, template) !== current.content || !isSameBackground(getBackground(show, ref, newIndex), current.background)) {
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
    changedVerses = editedVerses
    const waiting = Object.keys(get(outputs)).filter((id) => edited.includes(id) || editedVerses.includes(id) || getHeldOn(id).length)
    if (waiting.join() !== get(editedOutputs).join()) editedOutputs.set(waiting)

    forgetHidden()
    showEdited()
}

// a slider changes something many times a second
const UPDATE_MS = 100
let lastUpdate = -UPDATE_MS
let updateTimeout: ReturnType<typeof setTimeout> | null = null

function showEdited() {
    if (updateTimeout || !getEditedActive().length) return

    const rest = lastUpdate + UPDATE_MS - performance.now()
    if (rest > 0) {
        // the last change is always shown
        updateTimeout = setTimeout(() => {
            updateTimeout = null
            updateLiveState()
        }, rest)
        return
    }

    lastUpdate = performance.now()
    updateScreen()
}

function getEditedActive() {
    if (get(outLocked)) return []

    const active = getAllActiveOutputs().map(({ id }) => id)
    return get(editedOutputs).filter((id) => active.includes(id))
}

function hasEditedOverlays(outputId: string, { out, stageOutput }: Output) {
    const ids = [...new Set([...(out?.scene?.overlays || []), ...(out?.overlays || [])])]
    if (!ids.length || stageOutput) {
        delete shownOverlays[outputId]
        return false
    }

    const key = JSON.stringify([ids, out?.refresh || 0, out?.edited || 0])
    const content = toText(ids.map((id) => ({ items: get(overlays)[id]?.items, placeUnderSlide: get(overlays)[id]?.placeUnderSlide })))
    if (shownOverlays[outputId]?.key !== key) shownOverlays[outputId] = { key, content }

    return shownOverlays[outputId].content !== content
}

// the measured font size is stored whenever something is drawn
const toText = (value: unknown) => JSON.stringify(value, (key, a) => (key === "autoFontSize" ? undefined : a))

function hasEditedVerses(outputId: string, { out, stageOutput }: Output) {
    if (out?.slide?.id !== "temp" || !out.slide.scripture || stageOutput) {
        if (shownVerses[outputId]) triedLook = ""
        delete shownVerses[outputId]
        return false
    }

    const key = JSON.stringify([out.slide, out.refresh || 0, out.edited || 0])
    if (shownVerses[outputId]?.key !== key) {
        triedLook = ""
        const templateIds = getVerseTemplates(outputId)
        shownVerses[outputId] = { key, templateIds, look: getVersesLook(templateIds, get(shownTemplates)) }
    }

    const { templateIds, look } = shownVerses[outputId]
    return look !== getVersesLook(templateIds, get(shownTemplates))
}

function getVersesLook(templateIds: string[], allTemplates: { [id: string]: Template }) {
    // the chosen template also changes when only another Bible is opened. A choice of the user is in "heldScripture"
    const { template: _template, ...settings } = get(scriptureSettings)
    return toText([templateIds.map((id) => [allTemplates[id]?.items, allTemplates[id]?.settings]), settings])
}

/** An output can have its own template, which is laid over the slide. */
function getOutputTemplate({ out, style }: Output) {
    const { items, settings } = getStyleTemplate(out?.slide || null, get(styles)[out?.scene?.style || style || ""], undefined, get(shownTemplates))
    return { items, settings }
}

/** The items on an output the way they were when they were put there. */
export function getShownItems(outputId: string): Item[] {
    const slideItems: Item[] = JSON.parse(shown[outputId]?.content || "{}").items || []
    const shownOnes: { items?: Item[] }[] = JSON.parse(shownOverlays[outputId]?.content || "[]")
    return [...slideItems, ...shownOnes.flatMap(({ items }) => items || [])]
}

const getRef = (showId: string, layoutId: string): LayoutRef[] => _show(showId).layouts([layoutId]).ref()[0] || []

function getContent(show: Show, ref: LayoutRef[], index: number, template: Partial<Template>) {
    const slide = show.slides[ref[index]?.id]

    // "filterEnabled" is only in old files (pre 1.4.4)
    const data = (ref[index]?.data || {}) as Partial<SlideData> & { filterEnabled?: string[] }
    const { overlays, filter, filterEnabled } = data
    return toText({ items: slide?.items, color: slide?.settings?.color, overlays, filter, filterEnabled, backdropFilter: data["backdrop-filter"], template })
}

/** The background of a slide and how it looks. It continues on the next slides, until there is a new one. */
function getBackground(show: Show, ref: LayoutRef[], index: number): ShownBackground {
    const ownBackground = show.slides[ref[index]?.id]?.settings?.backgroundImage
    if (ownBackground && !ref[index]?.data?.background) return { path: ownBackground, look: "" }

    let mediaId = ""
    ref.slice(0, index + 1).forEach(({ data }) => {
        if (data.disabled) return
        if (slideHasAction(data.actions, "clear_background")) mediaId = ""
        else if (data.background) mediaId = data.background
    })
    // its own is shown, also on a slide that is turned off
    const media = show.media?.[ref[index]?.data?.background || mediaId]
    const path = media?.path || media?.id || ""
    return { path, look: path && (media.style || media.loop === false) ? JSON.stringify([media.style, media.loop]) : "" }
}

const isSameBackground = (a: ShownBackground, b: ShownBackground) => a.path === b.path && a.look === b.look

// the Bible can fail to load, and then these verses wait for the next change. It is forgotten when other verses are put on screen, or none
let triedLook = ""

/** Puts the edited version of the slide, overlays, files, timers and templates on screen. */
function updateScreen() {
    const outputIds = getEditedActive()

    const templateIds = outputIds.filter((id) => getHeldOn(id).some(isHeldTemplate))
    const hasEditedLook = outputIds.some((id) => changedVerses.includes(id) || (templateIds.includes(id) && get(outputs)[id].out?.slide?.id === "temp"))
    const isVerses = hasEditedLook && !!getLiveVerses(get(outputs))

    // the look of verses is part of what is put on the screen. That also releases the templates, so they still wait if it fails
    releaseHeld(outputIds.flatMap(getHeldOn).filter((id) => !isVerses || !isHeldTemplate(id)))
    if (isVerses) {
        const usedIds = [...new Set(outputIds.flatMap((id) => [...getHeldOn(id).filter(isHeldTemplate), ...(shownVerses[id]?.templateIds || [])]))]
        const look = getVersesLook(usedIds, get(templates)) + (get(scriptureSettings).template || "")
        if (look !== triedLook) {
            triedLook = look
            void showVersesAgain()
        }
    }

    // a file or timer is changed where it is, so the slide is not read again for it
    const changedIds = outputIds.filter((id) => changedOutputs.includes(id) || (!isVerses && templateIds.includes(id)))
    if (!changedIds.length) return

    changedIds.forEach((outputId) => {
        if (shown[outputId]) showNewBackground(outputId)
    })

    editOut(changedIds)
}

let isShowingVerses: Promise<void> | null = null
let nextVerses: { hasNewBackground: boolean } | null = null

/** Shows the verses from the Bible page the way they look now: the same verses, the same screen. A change that comes while they load is shown after it. */
export function showVersesAgain(hasNewBackground = false): Promise<void> {
    nextVerses = { hasNewBackground: hasNewBackground || !!nextVerses?.hasNewBackground }
    if (!isShowingVerses) isShowingVerses = showNextVerses()
    return isShowingVerses
}

async function showNextVerses() {
    while (nextVerses) {
        const { hasNewBackground } = nextVerses
        nextVerses = null
        await showVersesOnce(hasNewBackground)
    }
    isShowingVerses = null
}

async function showVersesOnce(hasNewBackground: boolean) {
    const outputIds = getAllActiveOutputs().map(({ id }) => id)
    const getSlides = () => outputIds.map((id) => JSON.stringify(get(outputs)[id]?.out?.slide))

    const before = getSlides()
    if (!(await showVersesInPlace(hasNewBackground))) return

    // an output with its own template can get exactly the same, and only looks at its template when it's told to
    const after = getSlides()
    const unchanged = outputIds.filter((_, i) => after[i] && after[i] === before[i])
    if (unchanged.length) editOut(unchanged)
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
    const oldBackground = current.background
    if (!isChosen && isSameBackground(newBackground, oldBackground)) return

    // it's on screen now, so it is not an edit any more
    current.background = newBackground
    // when it was cleared or replaced, a new look does not bring it back, and removing it leaves the other one
    const isReplaced = get(outputs)[outputId]?.out?.background?.showId !== showId
    if (!isChosen && isReplaced && (!newBackground.path || newBackground.path === oldBackground.path)) return

    if (!newBackground.path) {
        clearBackground(outputId)
        return
    }

    // only the background, so the actions of the slide don't start again
    const backgroundRef = ref.map((slide, i) => (i === index ? { ...slide, data: { id: slide.id, background: slide.data.background } } : slide))
    updateOut(showId, index, backgroundRef, true, outputId, 10, true)
}
