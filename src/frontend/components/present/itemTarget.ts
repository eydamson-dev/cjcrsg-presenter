import { get } from "svelte/store"
import type { Item, Show } from "../../../types/Show"
import { overlays, showsCache, templates } from "../../stores"
import { getAccess } from "../../utils/profile"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { isSlideLocked } from "../helpers/show"
import { canChangeShow } from "./setBackground"
import { storeShow } from "./storeShow"
import { canChangeTemplate } from "./templateBackgrounds"

// Where the items that the tools change are stored: on a slide, in a template or in an overlay.

export type ItemTarget = { type: "show"; showId: string; slideId: string } | { type: "template" | "overlay"; id: string }

/** The items as they are stored. Make a copy before changing them. */
export function getTargetItems(target: ItemTarget): Item[] {
    if (target.type === "show") return get(showsCache)[target.showId]?.slides?.[target.slideId]?.items || []
    if (target.type === "template") return get(templates)[target.id]?.items || []
    return get(overlays)[target.id]?.items || []
}

export const getTargetKey = (target: ItemTarget) => (target.type === "show" ? `show_${target.showId}_${target.slideId}` : `${target.type}_${target.id}`)

export function canChangeTarget(target: ItemTarget) {
    if (target.type === "show") {
        const show = get(showsCache)[target.showId]
        return !!show?.slides?.[target.slideId] && canChangeShow(show) && !isSlideLocked(target.showId, target.slideId)
    }
    if (target.type === "template") return canChangeTemplate(target.id)

    const overlay = get(overlays)[target.id]
    const profile = getAccess("overlays")
    // "overlay.locked" only keeps it on the screen when the others are cleared, it can still be edited
    return !!overlay && profile.global !== "read" && profile[overlay.category || ""] !== "read"
}

/** Stores the items of some slides of a show as one step. The caller leaves out the locked ones. */
export function storeSlideItems(showId: string, changed: { [slideId: string]: Item[] }, override = "", keepTemplate = false) {
    const show = get(showsCache)[showId]
    if (!show) return

    const slides = clone(show.slides)
    Object.entries(changed).forEach(([id, items]) => {
        slides[id].items = items
        if (!keepTemplate && slides[id].settings?.template) delete slides[id].settings.template
    })

    // a template would change the items back the next time the show is opened
    const settings: Show["settings"] = keepTemplate ? show.settings : { ...clone(show.settings), template: null }
    storeShow(showId, { slides, settings }, override)
}

/** One step to undo. Changes with the same "override" right after each other become one step. Returns false when it is locked or gone. */
export function storeTargetItems(target: ItemTarget, items: Item[], override = "", keepTemplate = false) {
    if (!canChangeTarget(target)) return false

    if (target.type === "show") {
        storeSlideItems(target.showId, { [target.slideId]: items }, override, keepTemplate)
        return true
    }

    const { id } = target
    const step = override ? { override: `${override}_${getTargetKey(target)}` } : {}
    // through "BACKGROUNDS", so the screen keeps the old template while the outputs are locked
    if (target.type === "template") history({ id: "BACKGROUNDS", newData: { templates: {}, shows: {}, items: { [id]: items } }, location: { page: "none", ...step } })
    else history({ id: "UPDATE", newData: { key: "items", data: items }, oldData: { id }, location: { page: "edit", id: "overlay_items", ...step } })
    return true
}
