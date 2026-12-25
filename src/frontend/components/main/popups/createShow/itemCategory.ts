import type { Categories } from "../../../../../types/Tabs"

export type ItemKind = "song" | "presentation"

/** Uses the category that is open in the library, unless that one is for the other kind of item. */
export function findCategory(kind: ItemKind, categories: Categories, openCategoryId: string | null | undefined): string | null {
    const isKind = (id: string, check: ItemKind) => !!categories[id] && (id === check || categories[id].icon === check)
    const other: ItemKind = kind === "song" ? "presentation" : "song"

    if (openCategoryId && categories[openCategoryId] && !categories[openCategoryId].isArchive && !isKind(openCategoryId, other)) return openCategoryId
    if (categories[kind]) return kind

    return Object.keys(categories).find((id) => isKind(id, kind) && !categories[id].isArchive) || null
}
