import type { Categories } from "../../../types/Tabs"
import { translateText } from "../../utils/language"
import { getCategoryKind } from "./kinds"
import { KIND_TABS } from "./tabButtons"

/** For a list with the categories of both kinds: one that has the same name as another gets the kind added. */
export function labelTwins<T extends { id: string; name: string }>(list: T[], categories: Categories): T[] {
    const names = list.map(({ name }) => name)
    return list.map((category) => {
        const kind = getCategoryKind(category.id, categories)
        if (!kind || names.indexOf(category.name) === names.lastIndexOf(category.name)) return category
        return { ...category, name: `${translateText(category.name) || category.name} (${translateText(KIND_TABS[kind].name)})` }
    })
}
