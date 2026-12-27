import { writable } from "svelte/store"

/** The items in the open list of songs or presentations, after category, tags and search. For "Select all". */
export const visibleItemIds = writable<string[]>([])
