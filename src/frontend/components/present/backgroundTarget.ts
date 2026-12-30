import { derived, get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { activeEdit, activePage, activeShow, showsCache, templates } from "../../stores"
import { newToast } from "../../utils/common"
import { getScriptureTemplateId } from "../drawer/bible/scripture"
import { getLayoutRef } from "../helpers/show"
import type { BackgroundSource } from "./backgroundSource"
import { presentScreen, type PresentScreen } from "./presentScreen"
import { canChangeShow, setBackground } from "./setBackground"
import { canChangeTemplate, setScriptureBackground, setTemplateBackground } from "./templateBackgrounds"
import { getTickedIndexes, tickedSlides } from "./tickedSlides"

/** What a background would be used for now. */
export type BackgroundTarget = { type: "song" | "presentation" | "scripture"; showId: string } | { type: "template"; templateId: string } | null

export function findBackgroundTarget(screen: PresentScreen, showId: string, show: Show | undefined, page: string, edit: { type?: string; id?: string }): BackgroundTarget {
    if (page === "edit") return edit.type === "template" && edit.id ? { type: "template", templateId: edit.id } : null
    // the verses on the Bible page are not a show
    if (page === "bible") return { type: "scripture", showId: "" }
    if (screen !== "song" && screen !== "slides") return null
    if (screen === "song") return { type: "song", showId }
    return { type: show?.reference?.type === "scripture" ? "scripture" : "presentation", showId }
}

export const backgroundTarget = derived([presentScreen, activeShow, showsCache, activePage, activeEdit], ([screen, active, shows, page, edit]) => {
    const showId = active?.id || ""
    return findBackgroundTarget(screen, showId, shows[showId], page, edit)
})

/** False when it is locked or the profile can only read it. */
export function canUseBackground(target: BackgroundTarget) {
    if (!target) return false
    if (target.type === "template") return !!get(templates)[target.templateId] && canChangeTemplate(target.templateId)

    if (target.type === "scripture" && !target.showId) return canChangeTemplate(getScriptureTemplateId())

    const show = get(showsCache)[target.showId]
    // a song without words has no slide to put it on
    return !!show && canChangeShow(show) && getLayoutRef(target.showId).length > 0
}

/** The slides of a presentation that are ticked, with the open one. */
export function getSelectedSlideIndexes(showId: string) {
    return getTickedIndexes(showId, get(tickedSlides), get(activeEdit).slide ?? 0, getLayoutRef(showId).length)
}

/** The slides of a presentation: the ticked ones, only the open one, or all of them. */
export type SlideScope = "ticked" | "open" | "all"

function getIndexes(showId: string, scope: SlideScope) {
    if (scope === "all") return "all"
    return scope === "open" ? [get(activeEdit).slide ?? 0] : getSelectedSlideIndexes(showId)
}

const songStores = new Map<string, () => void>()

/** The song editor keeps typed words for a moment. They are stored first, as storing them later would undo the background. */
export function beforeSongBackground(showId: string, store: () => void) {
    songStores.set(showId, store)
    return () => {
        if (songStores.get(showId) === store) songStores.delete(showId)
    }
}

export function storeTypedWords(showId: string) {
    songStores.get(showId)?.()
}

/** Uses the source on the target. A song always gets it on all of its slides. */
export async function applyBackground(source: BackgroundSource | null, scope: SlideScope = "ticked", target: BackgroundTarget = get(backgroundTarget)) {
    if (!source || !target) return

    let changed = false
    if (target.type === "song") {
        storeTypedWords(target.showId)
        changed = setBackground(target.showId, "all", source)
    } else if (target.type === "presentation") changed = setBackground(target.showId, getIndexes(target.showId, scope), source)
    else {
        // saving it first can take a while
        if (source.type === "media" && source.media.path?.startsWith("http")) newToast("toast.background_preparing")
        changed = target.type === "template" ? await setTemplateBackground(target.templateId, source) : await setScriptureBackground(source)
    }

    if (!changed) newToast("toast.background_not_changed")
}
