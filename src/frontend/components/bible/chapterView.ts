import { derived } from "svelte/store"
import { special } from "../../stores"

/** The chapters are one list, and not side by side. */
export const isChapterList = derived(special, ($special) => $special.bibleChapters === "list")

export function switchChapterView() {
    special.update((a) => ({ ...a, bibleChapters: a.bibleChapters === "list" ? "grid" : "list" }))
}
