import { get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { showsCache } from "../../stores"
import { getAccess } from "../../utils/profile"
import type { BackgroundSource } from "./backgroundSource"
import { changeBackgrounds, changeBackgroundStyle, getUnlockedIndexes, type BackgroundChange, type ShowParts } from "./slideBackgrounds"
import { storeShow } from "./storeShow"

/** The indexes are places in the arrangement, like in "getLayoutRef": the open one, unless another is named. A song always uses "all". Returns false if nothing could be changed. */
export function setBackground(showId: string, indexes: number[] | "all", source: BackgroundSource, layoutId?: string) {
    const changes = getBackgroundChanges(get(showsCache)[showId], indexes, source, layoutId)
    if (changes) storeShow(showId, changes)
    return !!changes
}

/** Changes only how the background of these slides looks. Moving a slider is one step to undo. The screen stays as it is. Returns false if nothing could be changed. */
export function setBackgroundStyle(showId: string, indexes: number[] | "all", change: BackgroundChange) {
    const changes = getStyleChanges(get(showsCache)[showId], indexes, change)
    if (changes) storeShow(showId, changes, `background_style_${Object.keys(change).join("_")}_${indexes}`)
    return !!changes
}

/** The changed parts of the show. Null if nothing can be changed. */
export function getBackgroundChanges(show: Show | undefined, indexes: number[] | "all", source: BackgroundSource, layoutId?: string): ShowParts | null {
    return getChanges(show, indexes, (id, unlocked) => changeBackgrounds(show!, id, unlocked, source), layoutId)
}

export function getStyleChanges(show: Show | undefined, indexes: number[] | "all", change: BackgroundChange): ShowParts | null {
    return getChanges(show, indexes, (layoutId, unlocked) => changeBackgroundStyle(show!, layoutId, unlocked, change))
}

function getChanges(show: Show | undefined, indexes: number[] | "all", change: (layoutId: string, unlocked: number[]) => ShowParts | null, layoutId = show?.settings?.activeLayout || "") {
    if (!show?.layouts?.[layoutId] || !canChangeShow(show)) return null

    const unlocked = getUnlockedIndexes(show, layoutId, indexes)
    return unlocked.length ? change(layoutId, unlocked) : null
}

/** Locked shows, and shows the profile can only read, stay as they are. */
export function canChangeShow(show: Show) {
    const profile = getAccess("shows")
    return !show.locked && profile.global !== "read" && profile[show.category || ""] !== "read"
}
