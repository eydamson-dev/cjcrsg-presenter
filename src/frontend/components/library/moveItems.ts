import { get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { categories, outputs, shows, showsCache } from "../../stores"
import { wait } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { loadShows } from "../helpers/setShow"
import { canPutInCategory, getItemKind, getKindSettings, type ItemKind } from "./kinds"
import { switchKind } from "./openKind"

/** The ids of the items that are changed, and of those that can't be. */
export type MoveResult = { moved: string[]; skipped: string[] }

/** Puts items in a category for their own kind, or in none with null. Items of the other kind stay where they are. */
export function putInCategory(ids: string[], categoryId: string | null): Promise<MoveResult> {
    const canPut = (show: Show) => canPutInCategory(show, categoryId, get(categories)) && (categoryId === null || canWrite(categoryId))

    return changeItems(ids, (id, show) => {
        if (!canWrite(show.category) || !canPut(show) || changesOutput(id, show, categoryId)) return null

        // it could be the category that made it a song or a presentation
        const kind = getItemKind(show, get(categories))
        const isSameKind = getItemKind({ ...show, category: categoryId }, get(categories)) === kind
        return { category: categoryId, ...(isSameKind ? {} : { settings: getKindSettings(show, kind) }) }
    })
}

/** Makes songs of presentations, or the other way around. They get no own category. */
export function moveToKind(ids: string[], kind: ItemKind): Promise<MoveResult> {
    const category = get(categories)[kind] ? kind : null

    return changeItems(ids, (id, show) => {
        if (!canMoveToKind(id, kind) || getItemKind(show, get(categories)) === kind || changesOutput(id, show, category)) return null
        // the time makes the change reach the other computers
        return { category, settings: getKindSettings(show, kind), timestamps: { ...show.timestamps, modified: Date.now() } }
    })
}

/** If "This is a song" or "This is a presentation" can be used on an item: not when it's locked, read-only or of that kind already. */
export function canMoveToKind(id: string, kind: ItemKind) {
    const item = get(shows)[id]
    return !!item && !item.locked && canWrite(item.category) && getItemKind(item, get(categories)) !== kind
}

/** Creates an empty category for songs or for presentations. It's opened, to give it a name. */
export function createOwnCategory(kind: ItemKind) {
    switchKind(kind)
    history({ id: "UPDATE", location: { page: "drawer", id: "category_shows" } })
}

function canWrite(categoryId: string | null) {
    const access = getAccess("shows")
    return ![access.global, access[categoryId || ""]].some((type) => type === "read" || type === "none")
}

/** A category can show the metadata of the song on the screen. */
function changesOutput(id: string, show: Show, categoryId: string | null) {
    const getMetadata = (category: string | null) => JSON.stringify(get(categories)[category || ""]?.metadata || {})
    return isOnScreen(id) && getMetadata(show.category) !== getMetadata(categoryId)
}

export function isOnScreen(id: string) {
    return Object.values(get(outputs)).some((output) => output?.out?.slide?.id === id)
}

type Change = Partial<Pick<Show, "category" | "settings" | "timestamps">>

/** One step to undo for all of the items. */
async function changeItems(ids: string[], getChange: (id: string, show: Show) => Change | null): Promise<MoveResult> {
    const uniqueIds = [...new Set(ids)]
    await loadAll(uniqueIds.filter((id) => get(shows)[id]))

    const data = uniqueIds.flatMap((id) => {
        const show = get(showsCache)[id]
        const change = show && get(shows)[id] ? getChange(id, show) : null
        return change ? [{ id, show: toHistoryData(show, change) }] : []
    })
    if (data.length) history({ id: "SHOWS", newData: { replace: true, keepCache: true, data }, location: { page: "drawer" } })

    const moved = data.map(({ id }) => id)
    return { moved, skipped: uniqueIds.filter((id) => !moved.includes(id)) }
}

/** History takes these marks away from the list, if they are not in the change. */
export function toHistoryData(show: Show, change: Change): Partial<Show> {
    const { origin, private: isPrivate, locked } = show
    return clone({ ...(origin ? { origin } : {}), ...(isPrivate ? { private: true } : {}), ...(locked ? { locked: true } : {}), ...change })
}

/** Only these are in "showsCache" after it, the files of others can't be read. */
export async function loadAll(ids: string[]) {
    if (ids.every((id) => get(showsCache)[id])) return
    await loadShows(ids)
    // a moment after it has loaded, everything is marked as saved
    await wait(250)
}
