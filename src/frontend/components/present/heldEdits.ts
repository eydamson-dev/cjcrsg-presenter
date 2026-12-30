import { derived, get, writable, type Writable } from "svelte/store"
import type { MediaStyle } from "../../../types/Main"
import type { Item, OutSlide, Timer } from "../../../types/Show"
import { activeTimers, media, outputs, overlays, showsCache, styles, timers, transitionData } from "../../stores"
import { clone } from "../helpers/array"
import { getMediaStyle } from "../helpers/media"
import { getStyleTemplate } from "../helpers/output"
import { _show } from "../helpers/shows"
import { getTemplateOutBackground } from "../helpers/templateBackground"
import { VideoPlayer } from "../media/video/videoPlayer"
import { getStyledSpeed } from "./backgroundStyle"
import { getShownItems } from "./liveState"

// A file and a timer are shared: everything that shows them reads the same settings. So when one is edited while it is on the
// screen, its old settings are kept here, and the outputs use these until the screen is updated. This is never saved.

type List<T> = { [id: string]: T }
/** Changes the copy it gets, or returns a new one. */
type Change<T> = (value: T) => T | void

/** The old settings of what is on the screen and was edited since. Empty when nothing waits. */
export const heldMedia: Writable<List<MediaStyle>> = writable({})
export const heldTimers: Writable<List<Timer>> = writable({})

const layOver = <T>([all, held]: [List<T>, List<T>]) => (Object.keys(held).length ? { ...all, ...held } : all)
/** What the outputs show. */
export const shownMedia = derived([media, heldMedia], (lists) => layOver<MediaStyle>(lists))
export const shownTimers = derived([timers, heldTimers], (lists) => layOver<Timer>(lists))

/** A running timer goes on with the ones it was started with. */
export const TIMER_TIMES = ["start", "end", "startDynamic", "endDynamic"]

// EDIT

/** For every tool that edits a file. */
export function editMedia(path: string, change: Change<MediaStyle>) {
    edit(media, heldMedia, path, change)
    if (!get(heldMedia)[path]) VideoPlayer.updateProperties(path)
}

/** For every tool that edits a timer. */
export function editTimer(id: string, change: Change<Timer>) {
    const old = edit(timers, heldTimers, id, change)
    if (!get(heldTimers)[id]) updateRunningTimer(id, old)
}

function edit<T extends object>(store: Writable<List<T>>, held: Writable<List<T>>, id: string, change: Change<T>): T {
    const old = clone(get(store)[id] || ({} as T))
    const copy = clone(old)
    const value = change(copy) || copy

    const shown = get(held)[id] || (isOnScreen(id) ? old : null)
    const isWaiting = !!shown && getChangedKeys(shown, value).length > 0

    // first, so the outputs never get the new settings
    if (isWaiting && !get(held)[id]) held.update((a) => ({ ...a, [id]: shown }))

    store.update((a) => {
        a[id] = value
        return a
    })

    // changed back to what is on the screen
    if (!isWaiting) take(held, [id])
    return old
}

/** For a change that is not made by an edit tool, like one from the API: it's on the screen at once, and what was edited still waits. */
export function changeHeldTimer(id: string, changes: Partial<Timer>) {
    if (get(heldTimers)[id]) heldTimers.update((a) => ({ ...a, [id]: { ...a[id], ...changes } }))
}

// not set, turned off and empty look the same
const toText = (value: unknown) => JSON.stringify(value === "" || value === false ? undefined : value)
function getChangedKeys(old: object, value: object) {
    return [...new Set([...Object.keys(old), ...Object.keys(value)])].filter((key) => toText(old[key]) !== toText(value[key]))
}

// SHOW

/** The screen gets the new settings, of everything when no ids are given. A video or timer that is playing goes on. */
export function releaseHeld(ids?: string[]) {
    const files = take(heldMedia, ids)
    const oldTimers = take(heldTimers, ids)

    files.forEach(([path, old]) => updateShownFile(path, old))
    oldTimers.forEach(([id, old]) => updateRunningTimer(id, old))
}

function take<T>(held: Writable<List<T>>, ids?: string[]) {
    const all = Object.entries(get(held))
    const taken = all.filter(([id]) => !ids || ids.includes(id))
    if (taken.length) held.set(Object.fromEntries(all.filter((entry) => !taken.includes(entry))))
    return taken
}

function updateShownFile(path: string, old: MediaStyle) {
    const file: MediaStyle = get(media)[path] || {}
    const changedKeys = getChangedKeys(old, file)
    // the ones a background is put on the screen with. "style" is not the one of the file there
    const keys = Object.keys(getMediaStyle(undefined, undefined)).filter((key) => key !== "style" && changedKeys.includes(key))
    const isLoopChanged = changedKeys.includes("loop") && file.loop !== undefined

    const outputIds = Object.entries(get(outputs)).flatMap(([id, { out }]) => ((out?.background?.path || out?.background?.id) === path ? id : []))
    if (outputIds.length && (keys.length || isLoopChanged)) {
        outputs.update((a) => {
            outputIds.forEach((id) => {
                const background = clone(a[id].out!.background!)
                keys.forEach((key) => {
                    if (file[key] === undefined) delete background[key]
                    else background[key] = clone(file[key])
                })
                // a song decides itself if its background is repeated
                if (isLoopChanged && !background.showId) background.loop = file.loop
                a[id].out!.background = background
            })
            return a
        })
    }

    outputIds.forEach((id) => {
        const background = get(outputs)[id].out!.background!
        const playing = VideoPlayer.getPlaying(path, [id])
        // repeat can also be changed while it's playing
        if (playing) VideoPlayer.changePlaying(path, id, isLoopChanged ? background.loop === true : !!playing.loop, getStyledSpeed(file.speed, background.style))
    })
    VideoPlayer.updateProperties(path)
}

/** A timer that was started has its own copy. */
function updateRunningTimer(id: string, old: Timer) {
    const timer = get(timers)[id]
    if (!timer || !get(activeTimers).some((a) => a.id === id)) return

    const keys = getChangedKeys(old, timer).filter((key) => key !== "type" && !TIMER_TIMES.includes(key))
    if (!keys.length) return

    activeTimers.update((a) => a.map((running) => (running.id === id ? { ...running, ...Object.fromEntries(keys.map((key) => [key, timer[key]])) } : running)))
}

/** Something that is put on the screen, also when it's there already, is shown the way it is now. */
export function releaseShownAgain(type: string, data: any, outputIds: string[]) {
    if (!data || !getHeldIds().length) return

    if (type === "background") releaseHeld([data.path || data.id])
    else if (type === "slide") releaseHeld(getItemIds(getSlideItems(data)))
    else if (type === "overlays") {
        // the others are only kept, or taken off
        const current = outputIds.flatMap((id) => get(outputs)[id]?.out?.overlays || [])
        const added = [data].flat().filter((id) => !current.includes(id))
        releaseHeld(getItemIds(getOverlayItems(added)))
    }
}

/** The old settings are not needed when no output shows them any more. */
export function forgetHidden() {
    if (!getHiddenIds().length) return

    // what is taken off has to keep its look until it has faded out
    const transitions = get(transitionData)
    setTimeout(() => releaseHeld(getHiddenIds()), 3000 + Math.max(transitions.text?.duration || 0, transitions.media?.duration || 0))
}

// ON THE SCREEN

const getHeldIds = () => [...Object.keys(get(heldMedia)), ...Object.keys(get(heldTimers))]
const getHiddenIds = () => getHeldIds().filter((id) => !isOnScreen(id))
const isOnScreen = (id: string) => Object.keys(get(outputs)).some((outputId) => getShownIds(outputId).includes(id))

/** The files and timers on this output that wait for "Update screen". */
export function getHeldOn(outputId: string) {
    const heldIds = getHeldIds()
    if (!heldIds.length) return []

    const shownIds = getShownIds(outputId)
    return heldIds.filter((id) => shownIds.includes(id))
}

/** All files and timers that an output shows. */
function getShownIds(outputId: string): string[] {
    const output = get(outputs)[outputId]
    if (!output || output.enabled === false || output.stageOutput) return []

    const { slide, background, overlays: overlayIds = [], scene } = output.out || {}
    const style = get(styles)[scene?.style || output.style || ""]
    const template = getStyleTemplate(slide || null, style)

    const files = [background?.path || background?.id, scene?.media?.path || scene?.media?.id, style?.backgroundImage, getTemplateOutBackground(template?.settings)?.path]
    // an item that was removed from the slide is on the screen until that is updated
    const items = [...getShownItems(outputId), ...getSlideItems(slide), ...getOverlayItems([...overlayIds, ...(scene?.overlays || [])]), ...(template?.items || [])]

    return [...files.filter((path): path is string => !!path), ...getItemIds(items)]
}

function getSlideItems(slide: OutSlide | null | undefined): Item[] {
    if (!slide) return []
    if (slide.tempItems) return slide.tempItems
    if (!slide.layout || slide.index === undefined) return []

    const ref = _show(slide.id).layouts([slide.layout]).ref()[0] || []
    return get(showsCache)[slide.id]?.slides?.[ref[slide.index]?.id]?.items || []
}

const getOverlayItems = (ids: string[]): Item[] => ids.flatMap((id) => get(overlays)[id]?.items || [])

function getItemIds(items: Item[]): string[] {
    return items.flatMap((item) => (item?.type === "media" ? item.src : item?.type === "timer" ? item.timer?.id || item.timerId : "") || [])
}
