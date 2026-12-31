import type { Show, ShowList, TrimmedShow } from "../../../types/Show"
import { getKindInfo } from "../../../types/ShowKind"
import type { Categories, Category } from "../../../types/Tabs"

// Songs and presentations are the same in the files. This is the only place that tells them apart.

export type ItemKind = "song" | "presentation"
export const KINDS: ItemKind[] = ["song", "presentation"]

export interface Song extends ShowList {
    kind: "song"
}
export interface Presentation extends ShowList {
    kind: "presentation"
}
export type LibraryItem = Song | Presentation
export type ItemOf<K extends ItemKind> = Extract<LibraryItem, { kind: K }>

export interface SongCategory extends Category {
    id: string
    kind: "song"
}
export interface PresentationCategory extends Category {
    id: string
    kind: "presentation"
}
export type LibraryCategory = SongCategory | PresentationCategory
export type CategoryOf<K extends ItemKind> = Extract<LibraryCategory, { kind: K }>

const EDITORS = { song: "lyrics", presentation: "slides" } as const

export const getOtherKind = (kind: ItemKind): ItemKind => (kind === "song" ? "presentation" : "song")

/** The two categories that are always there. They are not listed, their items are only in "All". */
export const isBuiltInCategory = (categoryId: string | null | undefined): categoryId is ItemKind => KINDS.includes(categoryId as ItemKind)

// CATEGORIES

/** Null if the category does not tell, then it's decided by the items in it. */
export function getCategoryKind(categoryId: string | null | undefined, categories: Categories): ItemKind | null {
    if (isBuiltInCategory(categoryId)) return categoryId

    const category = categories[categoryId || ""]
    if (KINDS.includes(category?.kind as ItemKind)) return category.kind!
    return KINDS.find((kind) => category?.icon === kind) || null
}

/** The own categories of a kind. One that is not split yet is listed for each kind of item it has, or for both if it's empty. */
export function getOwnCategories<K extends ItemKind>(kind: K, categories: Categories, items: TrimmedShow[]): CategoryOf<K>[] {
    const kindsById: { [key: string]: Set<ItemKind> } = {}
    items.forEach((item) => {
        if (item?.category) (kindsById[item.category] ??= new Set()).add(getItemKind(item, categories))
    })

    const isListed = (id: string) => {
        if (!categories[id] || isBuiltInCategory(id)) return false
        if (categories[id].kind) return getCategoryKind(id, categories) === kind
        return !kindsById[id] || kindsById[id].has(kind)
    }
    return Object.keys(categories)
        .filter(isListed)
        .map((id) => ({ ...categories[id], id, kind }) as CategoryOf<K>)
}

// ITEMS

/** Songs are edited as lyrics, presentations slide by slide. Works with an item in the list, and with the whole show. */
export function getItemKind(item: Show | TrimmedShow, categories: Categories): ItemKind {
    const { editor, hasSongParts } = "slides" in item ? getKindInfo(item) : item

    // chosen by the user, or scripture, calendar etc.
    if (editor) return editor === EDITORS.song ? "song" : "presentation"
    return getCategoryKind(item.category, categories) || (hasSongParts ? "song" : "presentation")
}

/**
 * False if it is surely the right one: the kind was chosen (by the item or its category) and the words agree.
 * True if it's only guessed from the content, or a presentation has song parts.
 */
export function mayBeWrongKind(item: Show | TrimmedShow, categories: Categories) {
    const { editor, hasSongParts } = "slides" in item ? getKindInfo(item) : item

    if (!editor && !getCategoryKind(item.category, categories)) return true
    return !!hasSongParts && getItemKind(item, categories) === "presentation"
}

/** False for an item from an old list, until its file is read again. */
export const isRead = (item: Show | TrimmedShow) => "slides" in item || item.hasSongParts !== undefined

/** An item that is not read can still have a category that tells. */
export function isKindKnown(item: Show | TrimmedShow, categories: Categories) {
    return isRead(item) || !!getCategoryKind(item.category, categories)
}

/** All that decides the kind, except for the content. */
export function getKindSource(show: Show, categories: Categories) {
    return JSON.stringify([getKindInfo(show).editor, show.category, getCategoryKind(show.category, categories)])
}

/** The icon of a category in the list of this kind. A second category has the icon of the first one, that can be the one of the other kind. */
export function getKindIcon(icon: string | null | undefined, kind: ItemKind | null): string {
    return kind && KINDS.includes(icon as ItemKind) ? kind : icon || ""
}

/** "reference" is only known when the item is loaded. Before that, a verse is known by the category all verses are put in. */
function isBibleVerse(item: Show | TrimmedShow, reference?: string) {
    if (reference) return reference === "scripture"
    return item.category === "scripture" && !("slides" in item) && item.editor === EDITORS.presentation
}

/** The name is also the name of the file, where ":" is not allowed. So "Juan 3,16" is shown as "Juan 3:16". */
export function getShownName(item: Show | TrimmedShow | undefined, reference?: string, divider = ":"): string {
    const name = item?.name || ""
    return item && isBibleVerse(item, reference) ? name.replace(/(\d),(?=\d)/g, (_, digit) => digit + divider) : name
}

/** Every item of a kind has the same icon, whatever its category is. A Bible verse and a calendar event are known by their reference. */
export function getItemIcon(item: Show | TrimmedShow, categories: Categories, reference?: string): string {
    if (isBibleVerse(item, reference)) return "scripture"
    if (reference === "calendar") return "event"
    return getItemKind(item, categories)
}

/** The settings that make it an item of this kind, whatever its category and content are. */
export function getKindSettings(show: Show, kind: ItemKind): Show["settings"] {
    return { ...show.settings, editor: EDITORS[kind] }
}

/** The only way from an item in the list to a song or a presentation. */
export function toLibraryItem(item: ShowList, categories: Categories): LibraryItem {
    return { ...item, kind: getItemKind(item, categories) }
}

export const isSong = (item: LibraryItem): item is Song => item.kind === "song"
export const isPresentation = (item: LibraryItem): item is Presentation => item.kind === "presentation"

/** The songs or the presentations in a list, in the same order. */
export function getItems<K extends ItemKind>(kind: K, items: ShowList[], categories: Categories): ItemOf<K>[] {
    return items.filter(Boolean).flatMap((item) => {
        const libraryItem = toLibraryItem(item, categories)
        return libraryItem.kind === kind ? [libraryItem as ItemOf<K>] : []
    })
}

export type ItemCounts = { all: number; unlabeled: number; categories: { [key: string]: number } }

/** How many there are in "All", in "Unlabeled" and in each category. Archived ones are not in "All". */
export function getCounts(items: LibraryItem[], categories: Categories): ItemCounts {
    const counts: ItemCounts = { all: 0, unlabeled: 0, categories: {} }
    items.forEach(({ category: id }) => {
        const category = id ? categories[id] : null
        if (!category?.isArchive) counts.all++
        if (category) counts.categories[id!] = (counts.categories[id!] || 0) + 1
        else counts.unlabeled++
    })
    return counts
}

/** An item can only be in a category for its own kind. Every item can be without one. */
export function canPutInCategory(item: Show | TrimmedShow, categoryId: string | null, categories: Categories) {
    if (categoryId === null) return true
    if (!categories[categoryId]) return false
    return getCategoryKind(categoryId, categories) !== getOtherKind(getItemKind(item, categories))
}
