import { derived } from "svelte/store"
import { special } from "../../stores"

/** The words or slides have their own column beside the outputs, and are not below them. */
export const hasColumns = derived(special, ($special) => $special.presentLayout === "columns")

export function switchLayout() {
    special.update((a) => ({ ...a, presentLayout: a.presentLayout === "columns" ? "default" : "columns" }))
}
