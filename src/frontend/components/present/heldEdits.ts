import { derived, get, writable, type Writable } from "svelte/store"
import type { MediaStyle } from "../../../types/Main"
import type { Styles } from "../../../types/Settings"
import type { Item, OutSlide, Template, Timer } from "../../../types/Show"
import { activeTimers, media, outputs, overlays, scriptureSettings, showsCache, styles, templates, timers, transitionData } from "../../stores"
import { clone } from "../helpers/array"
import { getMediaStyle } from "../helpers/media"
import { getStyleTemplate } from "../helpers/output"
import { _show } from "../helpers/shows"
import { getTemplateOutBackground, getUsedScriptureTemplates, SCRIPTURE_STYLE_KEYS } from "../helpers/templateBackground"
import { VideoPlayer } from "../media/video/videoPlayer"
import { getStyledSpeed } from "./backgroundStyle"
import type { ServiceSettings } from "./fileTools"
import { getShownItems } from "./liveState"

// A file and a timer are shared: everything that shows them reads the same settings. So when one is edited while it is on the
// screen, its old settings are kept here, and the outputs use these until the screen is updated: at once, or after unlocking
// them. This is never saved.
// The same goes for the templates of scripture, and which of them is chosen, while scripture is on the screen.

type List<T> = { [id: string]: T }
/** Changes the copy it gets, or returns a new one. */
type Change<T> = (value: T) => T | void

/** The old settings of what is on the screen and was edited since. Empty when nothing waits. */
export const heldMedia: Writable<List<MediaStyle>> = writable({})
export const heldTimers: Writable<List<Timer>> = writable({})
export const heldTemplates: Writable<List<Template>> = writable({})
/** The template that was chosen for scripture, null when nothing waits. */
export const heldScripture: Writable<string | null> = writable(null)
/** Repeat and sound belong to the item in the service, and the screen has its own copy. These are the new ones, by file. */
export const heldPlaying: Writable<List<ServiceSettings>> = writable({})

const layOver = <T>([all, held]: [List<T>, List<T>]) => (Object.keys(held).length ? { ...all, ...held } : all)
/** What the outputs show. */
export const shownMedia = derived([media, heldMedia], (lists) => layOver<MediaStyle>(lists))
export const shownTimers = derived([timers, heldTimers], (lists) => layOver<Timer>(lists))
export const shownTemplates = derived([templates, heldTemplates], (lists) => layOver<Template>(lists))
export const shownScripture = derived([scriptureSettings, heldScripture], ([settings, held]): string => held ?? (settings.template || ""))

/** Stands for the choice of a template, between the ids of what is held. */
const SCRIPTURE_CHOICE = "scriptureSettings.template"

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

/** For every tool that edits the look of scripture. The templates that don't exist are left out. */
export function editTemplates(ids: string[], change: (template: Template, id: string) => Template | void) {
    const existing = ids.filter((id) => get(templates)[id])
    if (existing.length) editAll(templates, heldTemplates, existing, change)
}

/** For what changes the template in the store itself, like typing in it and an older step to undo. The screen keeps the old one while the outputs are locked. */
export function keepShownTemplate(id: string, apply: () => void) {
    const old = get(templates)[id]
    // first, so the outputs never get the new one
    if (old && !get(heldTemplates)[id] && isOnScreen(id)) heldTemplates.update((a) => ({ ...a, [id]: clone(old) }))

    apply()

    const held = get(heldTemplates)[id]
    const value = get(templates)[id]
    // it's changed back to what is on the screen
    if (held && value && !getChangedKeys(held, value).length) take(heldTemplates, [id])
}

/** Changes some items of a template or overlay without a step to undo. The screen keeps the old template while the outputs are locked. */
export function editTargetItems(type: "template" | "overlay", id: string, indexes: number[], change: (item: any) => void) {
    const apply = (value: { items: Item[]; modified?: number }) => {
        if (!value?.items) return
        indexes.forEach((i) => {
            const item = value.items[i]
            if (!item) return
            change(item)
            // it's measured again
            delete item.autoFontSize
        })
        value.modified = Date.now()
    }

    if (type === "template") editTemplates([id], apply)
    else
        overlays.update((a) => {
            apply(a[id])
            return a
        })
}

/** Chooses the template for all scripture. */
export function editScriptureChoice(templateId: string) {
    const shown = get(shownScripture)
    if (get(heldScripture) === null && shown !== templateId && isOnScreen(SCRIPTURE_CHOICE)) heldScripture.set(shown)

    scriptureSettings.update((a) => ({ ...a, template: templateId }))
    if (get(heldScripture) === templateId) heldScripture.set(null)
}

/** For Repeat and Sound of the item in the service: only the ones that were changed, with what they are now. */
export function editPlaying(path: string, settings: ServiceSettings) {
    const shown = getItemBackgrounds(path).map(([, background]) => ({
        loop: background.loop === true,
        muted: background.muted !== false
    }))
    const waiting: ServiceSettings = { ...get(heldPlaying)[path], ...settings }
    ;(Object.keys(waiting) as (keyof ServiceSettings)[]).forEach((key) => {
        if (shown.every((screen) => screen[key] === waiting[key])) delete waiting[key]
    })

    if (Object.keys(waiting).length) heldPlaying.update((a) => ({ ...a, [path]: waiting }))
    else take(heldPlaying, [path])
}

/** When the file is taken over by a song, which has its own repeat and sound. */
export const forgetPlaying = (path: string) => void take(heldPlaying, [path])

/** The outputs that show this file from the service, and not as the background of a song. */
function getItemBackgrounds(path: string) {
    return Object.entries(get(outputs)).flatMap(([id, { out }]) => {
        const background = out?.background
        return background && (background.path || background.id) === path && !background.showId ? [[id, background] as const] : []
    })
}

const edit = <T extends object>(store: Writable<List<T>>, held: Writable<List<T>>, id: string, change: Change<T>): T => editAll(store, held, [id], change)[id]

/** Returns the old ones. */
function editAll<T extends object>(store: Writable<List<T>>, held: Writable<List<T>>, ids: string[], change: (value: T, id: string) => T | void): List<T> {
    const oldValues: List<T> = {}
    const newValues: List<T> = {}
    const newHeld: List<T> = {}
    const notWaiting: string[] = []

    ids.forEach((id) => {
        const old = clone(get(store)[id] || ({} as T))
        const copy = clone(old)
        const value = change(copy, id) || copy
        oldValues[id] = old
        newValues[id] = value

        const shown = get(held)[id] || (isOnScreen(id) ? old : null)
        // or it's changed back to what is on the screen
        if (!shown || !getChangedKeys(shown, value).length) notWaiting.push(id)
        else if (!get(held)[id]) newHeld[id] = shown
    })

    // first, so the outputs never get the new settings
    if (Object.keys(newHeld).length) held.update((a) => ({ ...a, ...newHeld }))
    store.update((a) => Object.assign(a, newValues))
    take(held, notWaiting)
    return oldValues
}

/** For a change that is not made by an edit tool, like one from the API: it's on the screen at once, and what was edited still waits. */
export function changeHeldTimer(id: string, changes: Partial<Timer>) {
    if (get(heldTimers)[id]) heldTimers.update((a) => ({ ...a, [id]: { ...a[id], ...changes } }))
}

// not set, turned off and empty look the same
// and a measured size or the time of a change is not an edit
const toText = (value: unknown) => JSON.stringify(value === "" || value === false ? undefined : value, (key, a) => (key === "autoFontSize" ? undefined : a))
function getChangedKeys(old: object, value: object) {
    return [...new Set([...Object.keys(old), ...Object.keys(value)])].filter((key) => key !== "modified" && toText(old[key]) !== toText(value[key]))
}

// SHOW

/** The screen gets the new settings, of everything when no ids are given. A video or timer that is playing goes on. */
export function releaseHeld(ids?: string[]) {
    const files = take(heldMedia, ids)
    const oldTimers = take(heldTimers, ids)
    const playing = take(heldPlaying, ids)
    // the outputs read these when they are drawn again
    take(heldTemplates, ids)
    if (get(heldScripture) !== null && (!ids || ids.includes(SCRIPTURE_CHOICE))) heldScripture.set(null)

    files.forEach(([path, old]) => updateShownFile(path, old))
    oldTimers.forEach(([id, old]) => updateRunningTimer(id, old))
    playing.forEach(([path, settings]) => updatePlaying(path, settings))
}

function updatePlaying(path: string, settings: ServiceSettings) {
    getItemBackgrounds(path).forEach(([outputId]) => {
        outputs.update((a) => {
            a[outputId].out!.background = {
                ...a[outputId].out!.background!,
                ...settings
            }
            return a
        })

        const playing = VideoPlayer.getPlaying(path, [outputId])
        if (!playing) return
        if (settings.loop !== undefined) VideoPlayer.changePlaying(path, outputId, settings.loop, playing.speed)
        if (settings.muted !== undefined) VideoPlayer.setMuted(path, outputId, settings.muted)
    })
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

    activeTimers.update((a) =>
        a.map((running) =>
            running.id === id
                ? {
                      ...running,
                      ...Object.fromEntries(keys.map((key) => [key, timer[key]]))
                  }
                : running
        )
    )
}

/** Something that is put on the screen, also when it's there already, is shown the way it is now. */
export function releaseShownAgain(type: string, data: any, outputIds: string[]) {
    if (!data || !getHeldIds().length) return

    if (type === "background") {
        if (data.showId) forgetPlaying(data.path || data.id)
        releaseHeld([data.path || data.id])
    } else if (type === "slide") releaseHeld([...getItemIds(getSlideItems(data)), ...(isScripture(data) ? getHeldIds().filter(isHeldTemplate) : [])])
    else if (type === "overlays") {
        // the others are only kept, or taken off
        const current = outputIds.flatMap((id) => get(outputs)[id]?.out?.overlays || [])
        const added = [data].flat().filter((id) => !current.includes(id))
        releaseHeld(getItemIds(getOverlayItems(added)))
    }
}

/** What was edited in the look of scripture is not kept from the screen any more. */
export const releaseScripture = () => releaseHeld(getHeldIds().filter(isHeldTemplate))

/** The old settings are not needed when no output shows them any more. */
export function forgetHidden() {
    if (!getHiddenIds().length) return

    // what is taken off has to keep its look until it has faded out
    const transitions = get(transitionData)
    setTimeout(() => releaseHeld(getHiddenIds()), 3000 + Math.max(transitions.text?.duration || 0, transitions.media?.duration || 0))
}

// ON THE SCREEN

const getHeldIds = () => [...Object.keys(get(heldMedia)), ...Object.keys(get(heldTimers)), ...Object.keys(get(heldPlaying)), ...Object.keys(get(heldTemplates)), ...(get(heldScripture) === null ? [] : [SCRIPTURE_CHOICE])]
/** A template for scripture, or which one is chosen. */
export const isHeldTemplate = (id: string) => id === SCRIPTURE_CHOICE || id in get(heldTemplates)
const getHiddenIds = () => getHeldIds().filter((id) => !isOnScreen(id))
const isOnScreen = (id: string) => Object.keys(get(outputs)).some((outputId) => getShownIds(outputId).includes(id))

/** The files, timers and templates on this output that were edited, and are not shown yet. */
export function getHeldOn(outputId: string) {
    const heldIds = getHeldIds()
    if (!heldIds.length) return []

    const shownIds = getShownIds(outputId)
    return heldIds.filter((id) => shownIds.includes(id))
}

/** All files and timers that an output shows, and the templates of scripture. */
function getShownIds(outputId: string): string[] {
    const output = get(outputs)[outputId]
    if (!output || output.enabled === false || output.stageOutput) return []

    const { slide, background, overlays: overlayIds = [], scene } = output.out || {}
    const style = get(styles)[scene?.style || output.style || ""]
    const template = getStyleTemplate(slide || null, style, undefined, get(shownTemplates))

    const files = [background?.path || background?.id, scene?.media?.path || scene?.media?.id, style?.backgroundImage, getTemplateOutBackground(template?.settings)?.path]
    // an item that was removed from the slide is on the screen until that is updated
    const items = [...getShownItems(outputId), ...getSlideItems(slide), ...getOverlayItems([...overlayIds, ...(scene?.overlays || [])]), ...(template?.items || [])]

    return [...files.filter((path): path is string => !!path), ...getItemIds(items), ...getTemplateIds(slide, style, template)]
}

/** The templates that the verses from the Bible page have their look from on this output. */
export function getVerseTemplates(outputId: string) {
    const output = get(outputs)[outputId]
    const slide = output?.out?.slide
    if (slide?.id !== "temp") return []

    const style = get(styles)[output.out?.scene?.style || output.style || ""]
    return getTemplateIds(slide, style, {} as Template).filter((id) => id !== SCRIPTURE_CHOICE)
}

const isScripture = (slide: OutSlide | null | undefined) => slide?.id === "temp" || get(showsCache)[slide?.id || ""]?.reference?.type === "scripture"

/** The templates that the look of scripture on an output comes from. */
function getTemplateIds(slide: OutSlide | null | undefined, style: Styles | undefined, styleTemplate: Template): string[] {
    if (!isScripture(slide)) return []

    const all = get(shownTemplates)
    // a show has its own look, unless the output has another one
    if (slide!.id !== "temp") return Object.keys(all).filter((id) => all[id] === styleTemplate)

    const chosenId = get(shownScripture) || "scripture"
    const styleIds = SCRIPTURE_STYLE_KEYS.map((key) => style?.[key] || "").filter(Boolean)
    return [SCRIPTURE_CHOICE, ...getUsedScriptureTemplates(all, chosenId, chosenId, styleIds)]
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
