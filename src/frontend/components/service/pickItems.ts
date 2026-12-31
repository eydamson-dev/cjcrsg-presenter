import type { Categories } from "../../../types/Tabs"
import type { ProjectShowRef } from "../../../types/Projects"
import type { ShowList, TrimmedShows } from "../../../types/Show"
import { formatSearch, showSearch } from "../../utils/search"
import { getItems, type ItemKind } from "../library/kinds"

// What the window to pick a song or presentation shows.

export const isSearch = (search: string) => formatSearch(search.trim()).trim().length > 1

/** The same items as "All" in the library, or the matches of a search, best first. */
export function getPickList(kind: ItemKind, items: ShowList[], categories: Categories, access: { [key: string]: string }, search: string): ShowList[] {
    const list = (getItems(kind, items, categories) as ShowList[]).filter((a) => !categories[a.category || ""]?.isArchive && access[a.category || ""] !== "none")
    return isSearch(search) ? showSearch(search.trim(), list) : list
}

export type ServiceItem = { id: string; name: string }

/** The songs or presentations in a service, the last one first, each once. */
export function getServiceItems(serviceItems: ProjectShowRef[], kind: ItemKind, shows: TrimmedShows, categories: Categories): ServiceItem[] {
    const found: ServiceItem[] = []
    for (let i = serviceItems.length - 1; i >= 0; i--) {
        const { id, type } = serviceItems[i]
        if ((type || "show") !== "show" || !shows[id] || found.some((a) => a.id === id)) continue
        if (getItems(kind, [{ ...shows[id], id }], categories).length) found.push({ id, name: shows[id].name })
    }
    return found
}

/** The names that fit on one small line, and how many more there are. */
export function getServiceLine(items: ServiceItem[]) {
    return { shown: items.slice(0, 4), more: Math.max(0, items.length - 4) }
}
