import { get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { showsCache } from "../../stores"
import { getAccess } from "../../utils/profile"
import type { BackgroundSource } from "./backgroundSource"
import { changeBackgrounds, getUnlockedIndexes } from "./slideBackgrounds"
import { storeShow } from "./storeShow"

/** The indexes are places in the arrangement that is open, like in "getLayoutRef". A song always uses "all". Returns false if nothing could be changed. */
export function setBackground(showId: string, indexes: number[] | "all", source: BackgroundSource) {
    const changes = getBackgroundChanges(get(showsCache)[showId], indexes, source)
    if (changes) storeShow(showId, changes)
    return !!changes
}

/** The changed parts of the show. Null if nothing can be changed. */
export function getBackgroundChanges(show: Show | undefined, indexes: number[] | "all", source: BackgroundSource): Pick<Show, "layouts" | "media" | "slides"> | null {
    const layoutId = show?.settings?.activeLayout || ""
    if (!show?.layouts?.[layoutId] || !canChangeShow(show)) return null

    const unlocked = getUnlockedIndexes(show, layoutId, indexes)
    return unlocked.length ? changeBackgrounds(show, layoutId, unlocked, source) : null
}

/** Locked shows, and shows the profile can only read, stay as they are. */
export function canChangeShow(show: Show) {
    const profile = getAccess("shows")
    return !show.locked && profile.global !== "read" && profile[show.category || ""] !== "read"
}
