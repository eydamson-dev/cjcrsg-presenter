import { get } from "svelte/store"
import type { Categories, Category } from "../../../types/Tabs"
import { categories, contentProviderData, profiles } from "../../stores"
import { clone } from "../helpers/array"
import { getCategoryKind, getOtherKind, isBuiltInCategory, type ItemKind } from "./kinds"

// A category with the same name as another one, for the other kind of items.

/** Made from the first id, so it's the same on each computer. */
export function getSecondId(id: string, kind: ItemKind, $categories: Categories): string {
    // back to the category it was split from
    const ending = `_${getOtherKind(kind)}`
    const firstId = id.endsWith(ending) ? id.slice(0, -ending.length) : ""
    if (firstId && !isBuiltInCategory(firstId) && $categories[firstId]?.kind === kind) return firstId

    let secondId = `${id}_${kind}`
    while ($categories[secondId] && getCategoryKind(secondId, $categories) !== kind) secondId += "_2"
    return secondId
}

/** The id of a category for this kind with the name of another one. It's created if there is none. */
export function getSecondCategory(id: string, kind: ItemKind): string {
    const secondId = getSecondId(id, kind, get(categories))
    createSecond(id, secondId, kind)
    return secondId
}

export function createSecond(id: string, secondId: string, kind: ItemKind) {
    if (get(categories)[secondId]?.kind === kind) return
    const isNew = !get(categories)[secondId]

    if (isNew) {
        // first, so it's never visible to a profile that can't see it
        const hasAccess = Object.values(get(profiles)).some((profile) => profile?.access?.shows?.[id])
        if (hasAccess) {
            profiles.update((a) => {
                Object.values(a).forEach((profile) => {
                    const access = profile?.access?.shows
                    if (access?.[id]) access[secondId] = access[id]
                })
                return a
            })
        }

        const synced: string[] = get(contentProviderData).churchApps?.syncCategories || []
        if (synced.includes(id) && !synced.includes(secondId)) {
            contentProviderData.update((a) => ({ ...a, churchApps: { ...a.churchApps, syncCategories: [...synced, secondId] } }))
        }
    }

    categories.update((a) => {
        const second: Category = isNew ? clone(a[id]) : a[secondId]
        a[secondId] = { ...second, kind }
        return a
    })
}
