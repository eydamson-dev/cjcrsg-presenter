import { get } from "svelte/store"
import type { Show, TrimmedShow } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { categories, drawerTabsData, special } from "../../stores"
import { getCategoryKind, getItemKind, getOtherKind, isBuiltInCategory, type ItemKind } from "./kinds"

// Which of songs and presentations is open in the library is a choice of the user.
// The open category is in "drawerTabsData", because FreeShow reads it there. The one of the other kind is remembered.

/** The lists that are not a category. */
const LISTS = ["all", "unlabeled", "locked", "number"]

export function getOpenKind($special: any): ItemKind {
    return $special.libraryTab === "song" ? "song" : "presentation"
}

/** The category or list to show for the open kind. It's "all" if the open category is not one of its own. */
export function getOpenCategory($special: any, activeSubTab: string | null | undefined, $categories: Categories): string {
    return checkCategory(getOpenKind($special), activeSubTab, $categories)
}

function checkCategory(kind: ItemKind, id: string | null | undefined, $categories: Categories) {
    if (!id) return "all"
    if (LISTS.includes(id)) return id
    if (!$categories[id] || isBuiltInCategory(id) || getCategoryKind(id, $categories) === getOtherKind(kind)) return "all"
    return id
}

/** Opens the songs or the presentations, with the category that was open the last time. */
export function switchKind(kind: ItemKind) {
    const current = getOpenKind(get(special))
    if (kind === current) return

    const lastOpen = getOpenCategory(get(special), get(drawerTabsData).shows?.activeSubTab, get(categories))
    const nextOpen = checkCategory(kind, get(special).libraryCategories?.[kind], get(categories))
    special.update((a) => ({ ...a, libraryTab: kind, libraryCategories: { ...a.libraryCategories, [current]: lastOpen } }))
    setOpenCategory(nextOpen)
}

/** Opens a category or a list, and the kind it is for. */
export function openCategory(id: string) {
    const kind = getCategoryKind(id, get(categories))
    if (kind) switchKind(kind)
    setOpenCategory(checkCategory(getOpenKind(get(special)), id, get(categories)))
}

/** Makes a new item visible in the library. "All" and "Unlabeled" stay open, if the kind does. */
export function openCategoryOfItem(item: Show | TrimmedShow) {
    const kind = getItemKind(item, get(categories))
    const isOpen = kind === getOpenKind(get(special))
    // made in another tab, like the Bible
    if (!isOpen && "reference" in item && item.reference?.type) return
    switchKind(kind)

    if (isOpen && LISTS.includes(get(drawerTabsData).shows?.activeSubTab || "")) return
    setOpenCategory(checkCategory(kind, item.category, get(categories)))
}

function setOpenCategory(id: string) {
    if (get(drawerTabsData).shows?.activeSubTab === id) return
    drawerTabsData.update((a) => {
        a.shows = { ...a.shows, enabled: a.shows?.enabled ?? true, activeSubTab: id }
        return a
    })
}

/** The open category, if a new item of this kind can be in it. */
export function getOpenCategoryFor(kind: ItemKind): string | null {
    const id = get(drawerTabsData).shows?.activeSubTab || ""
    return get(categories)[id] && getCategoryKind(id, get(categories)) !== getOtherKind(kind) ? id : null
}

/** The same for an imported item, which is a song if it has a verse, chorus etc. */
export function getOpenCategoryForShow(show: Show): string | null {
    return getOpenCategoryFor(getItemKind({ ...show, category: null }, get(categories)))
}
