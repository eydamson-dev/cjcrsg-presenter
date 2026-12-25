import { get } from "svelte/store"
import type { Show } from "../../../types/Show"
import { showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"

/** Stores the changed values of a show as one step in the history. Changes with the same "override" right after each other become one step. */
export function storeShow(showId: string, changes: Partial<Show>, override = "") {
    const show = get(showsCache)[showId]
    if (!show) return
    history({ id: "UPDATE", newData: { data: { ...clone(show), ...changes } }, oldData: { id: showId }, location: { page: "show", id: "show_key", ...(override ? { override: `${override}_${showId}` } : {}) } })
}
