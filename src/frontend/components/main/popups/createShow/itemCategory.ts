import type { Categories } from "../../../../../types/Tabs"
import { getCategoryKind, getOtherKind, type ItemKind } from "../../../library/kinds"

/** Uses the category that is open in the library, unless that one is for the other kind of item. */
export function findCategory(kind: ItemKind, categories: Categories, openCategoryId: string | null | undefined): string | null {
    if (openCategoryId && categories[openCategoryId] && !categories[openCategoryId].isArchive && getCategoryKind(openCategoryId, categories) !== getOtherKind(kind)) return openCategoryId
    if (categories[kind]) return kind

    return Object.keys(categories).find((id) => getCategoryKind(id, categories) === kind && !categories[id].isArchive) || null
}
