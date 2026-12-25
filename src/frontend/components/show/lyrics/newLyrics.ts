import { get } from "svelte/store"
import { convertText } from "../../../converters/txt"
import { showsCache } from "../../../stores"
import { translateText } from "../../../utils/language"
import { clone } from "../../helpers/array"
import { historyAwait } from "../../helpers/history"
import { checkName } from "../../helpers/show"

/** New songs and presentations get a temporary name. For songs it is replaced by the first line of the lyrics. */
export function hasTemporaryName(name = "", key = "new.song") {
    const temporaryName = translateText(key).toLowerCase()
    return name.toLowerCase().replace(/\s+\d+$/, "") === temporaryName
}

export function renameSong(showId: string, newName: string) {
    if (!newName.trim() || newName === get(showsCache)[showId]?.name) return

    const name = checkName(newName, showId)
    historyAwait([showId], { id: "SHOWS", newData: { data: [{ id: showId, show: { name } }], replace: true }, location: { page: "drawer" } })
}

/** Turns the first text of an empty song into slides: finds the parts, the metadata and the name. */
export function createLyrics(showId: string, text: string, origin = "") {
    const show = get(showsCache)[showId]
    if (!show || !text.trim()) return

    const name = hasTemporaryName(show.name) ? "" : show.name
    const { show: converted } = convertText({ id: showId, name, category: show.category, text, origin, returnData: true })

    const newShow = clone({
        name: converted.name || show.name,
        ...(converted.origin ? { origin: converted.origin } : {}),
        settings: { ...show.settings, activeLayout: converted.settings.activeLayout },
        meta: { ...show.meta, ...converted.meta },
        quickAccess: { ...show.quickAccess, ...converted.quickAccess },
        slides: converted.slides,
        layouts: converted.layouts
    })

    historyAwait([showId], { id: "SHOWS", newData: { data: [{ id: showId, show: newShow }], replace: true }, location: { page: "drawer" } })
}
