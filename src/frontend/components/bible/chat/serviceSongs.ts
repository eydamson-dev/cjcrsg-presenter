import type { ProjectShowRef } from "../../../../types/Projects"
import type { TrimmedShows } from "../../../../types/Show"
import type { Categories } from "../../../../types/Tabs"
import { getItemKind } from "../../library/kinds"

/** The titles of the songs in a service, in its order, each one once. */
export function getSongTitles(items: ProjectShowRef[], shows: TrimmedShows, categories: Categories): string[] {
    const titles = new Map<string, string>()

    for (const item of items) {
        if ((item.type || "show") !== "show") continue

        const show = shows[item.id]
        const name = show?.name?.trim()
        if (!name || getItemKind(show, categories) !== "song") continue

        const key = name.toLowerCase()
        if (!titles.has(key)) titles.set(key, name)
    }

    return [...titles.values()]
}
