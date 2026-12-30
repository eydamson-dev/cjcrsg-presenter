import type { BibleCategories } from "../../../types/Tabs"
import { getShortBibleName } from "../drawer/bible/scripture"

type Scriptures = { [key: string]: BibleCategories }

export type BibleItem = { id: string; shortName: string; name: string; favorite: boolean }
/** "name" is the language, or a text key for the groups that are not one. */
export type BibleGroup = { id: string; name: string; bibles: BibleItem[] }

// D7
const ROW_WITHOUT_STARS = 5
const NO_LANGUAGE = ["und", "mul", "mis", "zxx"]

/** "RV1909" for "Reina Valera 1909", "KJV" for "King James (Authorised) Version". */
export function getShortName(name: string) {
    // two together are already named by their short names
    if (name.includes(" + ")) return name

    const main = name.replace(/\(.*?\)/g, " ").replace(/^\s*(the )?holy bible\W+(?=\w)/i, "")
    // only latin letters can be shortened
    const short = /[a-z]/i.test(main) ? getShortBibleName(main) : name.slice(0, 3)
    // two editions can have the same name
    return short + (name.match(/\b(\d{4})\W*$/)?.[1] || "")
}

function toItem(id: string, bible: BibleCategories): BibleItem {
    const name = bible.customName || bible.name || ""
    // a collection is already named by its short names
    return { id, shortName: bible.collection ? name : getShortName(name), name, favorite: !!bible.favorite }
}

function getSorted(scriptures: Scriptures) {
    return Object.entries(scriptures)
        .map(([id, bible]) => toItem(id, bible))
        .sort((a, b) => a.name.localeCompare(b.name))
}

/** The starred Bibles, or the first ones. The open one is always there. */
export function getBibleRow(scriptures: Scriptures, openId: string) {
    const all = getSorted(scriptures)
    const starred = all.filter((a) => a.favorite)
    const row = starred.length ? starred : all.slice(0, ROW_WITHOUT_STARS)

    const open = all.find((a) => a.id === openId)
    return open && !row.includes(open) ? [...row, open] : row
}

function getLanguageName(code: unknown, locale: string) {
    if (typeof code !== "string") return ""
    const id = code.trim().toLowerCase().split(/[-_]/)[0]
    if (!/^[a-z]{2,3}$/.test(id) || NO_LANGUAGE.includes(id)) return ""

    try {
        return new Intl.DisplayNames([locale.replace("_", "-") || "en", "en"], { type: "language", fallback: "none" }).of(id) || ""
    } catch {
        return ""
    }
}

/** The Bibles by language. The language of the app comes first, then the ones with a star. */
export function getBibleGroups(scriptures: Scriptures, search: string, language: string): BibleGroup[] {
    const words = search.trim().toLowerCase()
    const found = getSorted(scriptures).filter((a) => !words || [a.shortName, a.name, scriptures[a.id].name || ""].some((name) => name.toLowerCase().includes(words)))

    const languages: { [name: string]: BibleItem[] } = {}
    const together: BibleItem[] = []
    const other: BibleItem[] = []
    found.forEach((item) => {
        const bible = scriptures[item.id]
        const name = bible.collection ? "" : getLanguageName(bible.metadata?.language, language)

        if (bible.collection) together.push(item)
        else if (name) (languages[name] ||= []).push(item)
        else other.push(item)
    })

    const ownLanguage = getLanguageName(language.split(/[-_]/)[0], language)
    const rank = (name: string) => (name === ownLanguage ? 0 : languages[name].some((a) => a.favorite) ? 1 : 2)
    const names = Object.keys(languages).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))

    const groups: BibleGroup[] = names.map((name) => ({ id: name, name, bibles: languages[name] }))
    groups.push({ id: "together", name: "bible.two_together", bibles: together }, { id: "other", name: "bible.other_bibles", bibles: other })
    return groups.filter((a) => a.bibles.length)
}
