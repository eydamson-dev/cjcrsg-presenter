// Plays a PowerPoint, and tells the outputs what it shows. PowerPoint itself is driven by src/electron/output/ppt/

import { get, writable, type Writable } from "svelte/store"
import type { PowerPointSlides, PowerPointStat, PowerPointState } from "../../../../electron/output/ppt/powerPointState"
import { canGoBack as canStatGoBack, canGoNext as canStatGoNext, effectsLeft } from "../../../../electron/output/ppt/powerPointState"
import { Main } from "../../../../types/IPC/Main"
import type { OutSlide } from "../../../../types/Show"
import { requestMain, sendMain } from "../../../IPC/main"
import { outLocked, outputs, presentationApps, presentationData, special } from "../../../stores"
import { customActionActivation } from "../../actions/actions"
import { areObjectsEqual } from "../../helpers/array"
import { getFileName, removeExtension } from "../../helpers/media"
import { getAllActiveOutputIds, setOutput } from "../../helpers/output"
import { clearBackground, clearTimers } from "../../output/clear"

type Item = { id: string; name?: string }
// isGone: PowerPoint does not run it any more, and its picture is left on the screen
type Playing = Item & { stat: PowerPointStat; screen?: OutSlide["screen"]; searches: number; isSearching?: boolean; onMonitor?: boolean; windowName?: string; isGone?: boolean }

/** The one that was asked for, until PowerPoint shows it. That takes some seconds. */
export const openingPowerPoint: Writable<Item | null> = writable(null)
/** What was read of each file. */
export const powerPointSlides: Writable<{ [path: string]: PowerPointSlides }> = writable({})

let playing: Playing | null = null

outLocked.subscribe((locked) => {
    if (locked) cancelOpening()
})

// ---- the slides of a file ----

// PowerPoint reads one file at a time, each for at most 10 minutes
const READ_TIME = 11 * 60 * 1000
const reading: { [path: string]: Promise<PowerPointSlides> } = {}

/** Asks again each time, as the file can have changed. What was read before stays in the store until then. */
export function readPowerPoint(path: string): Promise<PowerPointSlides> {
    // the show goes on with the file as it was
    const known = get(powerPointSlides)[path]
    if (playing?.id === path && known?.slides) return Promise.resolve(known)

    return readAgain(path)
}

function readAgain(path: string) {
    if (!reading[path]) reading[path] = read(path).finally(() => delete reading[path])
    return reading[path]
}

async function read(path: string) {
    const slides: PowerPointSlides = (await requestMain(Main.POWERPOINT_READ, { path }, undefined, READ_TIME)) || { error: "failed" }
    const known = get(powerPointSlides)[path]
    if (slides.error && playing?.id === path && known?.slides) return known

    powerPointSlides.update((a) => ({ ...a, [path]: slides }))
    updateShown()
    return slides
}

function getLastSlide(path: string) {
    const slides = get(powerPointSlides)[path]?.slides || []
    const last = slides.map((a) => !a.hidden).lastIndexOf(true) + 1
    return last || (playing?.id === path ? playing.stat.slides : 0) || 1
}

// ---- start and move ----

/** Nothing may come on the screen while it is locked, also not what was asked for before. */
function cancelOpening() {
    if (!get(openingPowerPoint)) return
    openingPowerPoint.set(null)
    // without an id: the one before can have ended already, to make place for this one
    sendMain(Main.PRESENTATION_CONTROL, { action: "stop" })

    if (!playing) return
    playing = { ...playing, screen: undefined, isGone: true }
    // its picture stays
    removeWindow(playing.id)
}

/** Shows this slide, 1 is the first. What is on the screen stays there until PowerPoint has started. */
export function startPowerPoint(item: Item, slide = 1): void {
    if (get(outLocked) || !item.id || get(presentationApps)?.length === 0) return

    const opening = get(openingPowerPoint)
    if (opening?.id === item.id) return goToSlide(slide)
    if (!opening && playing?.id === item.id && !playing.isGone) {
        const shown = getOutSlide(playing)
        // the outputs that were selected since
        getAllActiveOutputIds()
            .filter((id) => getOutputSlide(id)?.id !== item.id)
            .forEach((id) => setOutput("slide", shown, false, id))
        return goToSlide(slide)
    }

    openingPowerPoint.set({ id: item.id, name: item.name })
    // or the slide on the screen would go to its next one meanwhile
    clearTimers("", false)
    sendMain(Main.START_SLIDESHOW, { path: item.id, program: get(special).presentationApp || "PowerPoint", slide })
}

export function goToSlide(slide: number): void {
    if (get(outLocked) || !(get(openingPowerPoint) || playing)) return
    if (!get(openingPowerPoint) && playing!.isGone) return startPowerPoint(playing!, slide)
    // a Mac only knows "first"
    sendMain(Main.PRESENTATION_CONTROL, slide <= 1 ? { action: "first" } : { action: "goto", slide })
}

/** false at the last effect of the last slide, and when none is playing */
export const canGoNext = () => canStatGoNext(playing?.stat)
export const canGoBack = () => canStatGoBack(playing?.stat)

let isPressed = false
/** each output asks for the same step, right after each other */
function isSamePress() {
    if (isPressed) return true
    isPressed = true
    queueMicrotask(() => (isPressed = false))
    return false
}

/** Next or Back on an output: one step, or it starts. */
export function stepPowerPoint(outputId: string, item: Item, next: boolean) {
    // nothing is seen of it yet, so a second press is not meant as a step
    if (get(outLocked) || get(openingPowerPoint)) return

    // it plays already, but not on this output
    if (playing?.id === item.id && !getShowing(item.id).includes(outputId)) return setOutput("slide", getOutSlide(playing), false, outputId)

    if (isSamePress()) return
    // only its picture is there: the first press brings the same slide back
    if (playing?.id === item.id && playing.isGone) startPowerPoint(item, playing.stat.position)
    else if (playing?.id === item.id) sendMain(Main.PRESENTATION_CONTROL, { action: next ? "next" : "previous" })
    else startPowerPoint(item, next ? 1 : getLastSlide(item.id))
}

/** The keys Home and End. */
export function goToEdge(first: boolean) {
    if (!playing || get(openingPowerPoint) || isSamePress()) return
    goToSlide(first ? 1 : getLastSlide(playing.id))
}

// ---- what PowerPoint tells ----

export function receivePowerPoint({ slides, ...state }: PowerPointState) {
    // it comes each second
    if (!areObjectsEqual(get(presentationData), state)) presentationData.set(state)

    const opening = get(openingPowerPoint)
    const isOpening = opening?.id === state.id
    // a late answer of one that was stopped
    if (!isOpening && (!getShowing(state.id).length || (playing?.id === state.id && playing.isGone))) return

    if (state.stat?.state === "closed") {
        if (isOpening) openingPowerPoint.set(null)
        // a file that is not there leaves the PowerPoint before it on the screen. Any other one has taken its place already.
        if (state.error === "missing" && !getShowing(state.id).length) return

        if (isOpening && playing) stop(playing.id)
        playing = null
        // also while the outputs are locked, as PowerPoint is not there any more
        takeOff(getShowing())
        return
    }

    const isNew = playing?.id !== state.id
    if (isNew) playing = { id: state.id, name: (isOpening && opening?.name) || getOutputSlide(getShowing(state.id)[0])?.name, stat: state.stat, searches: 0 }
    playing!.stat = state.stat
    // a new show: the file can have been changed since the one before
    const isStartedAgain = !!playing!.isGone
    playing!.isGone = false
    // the output was turned off or on, or the file was changed: PowerPoint shows it in another window now
    const isOtherWindow = (playing!.onMonitor !== undefined && playing!.onMonitor !== state.screen) || (!!playing!.windowName && !!state.windowName && playing!.windowName !== state.windowName)
    if (!isNew && isOtherWindow) {
        playing = { ...playing!, screen: undefined, searches: 0, isSearching: false }
        removeWindow(state.id)
    }
    playing!.onMonitor = state.screen
    if (state.windowName) playing!.windowName = state.windowName
    if (slides) powerPointSlides.update((a) => ({ ...a, [state.id]: { slides } }))

    if (isOpening) {
        openingPowerPoint.set(null)
        clearTimers("", false)
        setOutput("slide", getOutSlide(playing!))
        clearBackground()
        // an output that is not selected can have the one before
        takeOff(getShowing().filter((id) => getOutputSlide(id)?.id !== state.id))
    }

    updateShown()
    // it can have been changed since the item was opened
    if (isNew || isStartedAgain) readAgain(state.id)
    if (state.windowName) findWindow(state.windowName)
    // it is told each second, so it comes when the outputs are not locked any more
    if (state.changed && !get(outLocked)) sendMain(Main.PRESENTATION_CONTROL, { action: "renew", id: state.id })
}

/** After something was put on the screen, or taken off. PowerPoint stops when no output shows it any more. */
export function stopReplacedPowerPoint(type: string, data: any) {
    if (isTakingOff) return
    if (type !== "slide" && !(type === "background" && data)) return

    const opening = get(openingPowerPoint)
    if (opening && data?.type !== "ppt") {
        openingPowerPoint.set(null)
        stop(opening.id)
    }

    if (!playing || getShowing(playing.id).some((id) => get(outputs)[id].enabled !== false)) return
    const { id } = playing
    playing = null
    // PowerPoint replaces the one before by itself
    if (data?.type !== "ppt") stop(id)
    takeOff(getShowing(id))
}

function removeWindow(path: string) {
    const ids = getShowing(path).filter((id) => getOutputSlide(id)?.screen)
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => {
            const { screen: _, ...slide } = a[id].out!.slide!
            a[id].out!.slide = slide
        })
        return a
    })
}

const stop = (id: string) => sendMain(Main.PRESENTATION_CONTROL, { action: "stop", id })

// ---- the outputs ----

const getOutputSlide = (outputId: string): OutSlide | null => get(outputs)[outputId]?.out?.slide || null

/** the outputs with this PowerPoint, or with any */
function getShowing(path?: string) {
    return Object.keys(get(outputs)).filter((id) => {
        const slide = getOutputSlide(id)
        return slide?.type === "ppt" && (path === undefined || slide.id === path)
    })
}

let isTakingOff = false
function takeOff(outputIds: string[]) {
    if (!outputIds.length) return
    // this is not the user who clears, so one that is opening goes on
    isTakingOff = true
    outputIds.forEach((id) => setOutput("slide", null, false, id))
    isTakingOff = false
    customActionActivation("slide_cleared")
}

function getOutSlide({ id, name, stat, screen }: Playing): OutSlide {
    const slides = get(powerPointSlides)[id]?.slides || []
    const index = stat.position - 1
    const current = slides[index]
    const next = slides.find((a, i) => i > index && !a.hidden)

    return {
        type: "ppt",
        id,
        name: name || removeExtension(getFileName(id)),
        page: index,
        pages: stat.slides,
        ...(screen && { screen }),
        powerPoint: { picture: current?.picture || "", nextPicture: next?.picture || "", notes: current?.notes || "", nextNotes: next?.notes || "", effectsLeft: effectsLeft(stat) }
    }
}

function updateShown() {
    if (!playing) return

    const slide = getOutSlide(playing)
    // a window that was chosen by the user stays
    const getNew = (id: string): OutSlide => ({ ...slide, ...getOutputSlide(id), page: slide.page, pages: slide.pages, powerPoint: slide.powerPoint })
    const changed = getShowing(playing.id).filter((id) => !areObjectsEqual(getOutputSlide(id)!, getNew(id)))
    if (!changed.length) return

    const isOtherSlide = changed.some((id) => getOutputSlide(id)?.page !== slide.page)
    // not "setOutput", as that would show it again, also on outputs that were selected since
    outputs.update((a) => {
        changed.forEach((id) => (a[id].out!.slide = getNew(id)))
        return a
    })
    if (isOtherSlide) customActionActivation("output_changed")
}

const MAX_SEARCHES = 20

/** The outputs show a picture of the window of PowerPoint. It can be there later than the first answer. */
async function findWindow(name: string) {
    const mine = playing
    if (!mine || mine.screen || mine.isSearching || mine.searches >= MAX_SEARCHES) return

    mine.isSearching = true
    mine.searches++
    const windows = (await requestMain(Main.GET_WINDOWS)) || []
    mine.isSearching = false

    // Windows can hide the extension
    const named = [name, removeExtension(name)].map((text) => windows.filter((a) => a.name.includes(text))).find((a) => a.length) || []
    // another program can have a file with this name open
    // and the user can have it open in PowerPoint: that window starts with the name of the file
    const found = named.find((a) => a.name.startsWith("PowerPoint") && !a.name.startsWith(name)) || named.find((a) => a.name.includes("PowerPoint")) || named[0]
    if (!found || playing !== mine) return

    mine.screen = { id: found.id, name: found.name }
    updateShown()
}
