import { get } from "svelte/store"
import { uid } from "uid"
import { ShowObj } from "../../../../classes/Show"
import { activePage, activeProject, activeShow, categories, drawerTabsData, editMode, focusMode } from "../../../../stores"
import { translateText } from "../../../../utils/language"
import { EMPTY_SHOW_SLIDE } from "../../../../values/empty"
import { clone } from "../../../helpers/array"
import { history } from "../../../helpers/history"
import { checkName } from "../../../helpers/show"
import { findCategory, type ItemKind } from "./itemCategory"

/** Creates an empty song, and opens it in the lyrics editor. */
export function createSong(name = "") {
    const show = newShow("song", name || translateText("new.song"))
    openInEditor(show, "text_edit")
}

/** Creates a presentation with one blank slide, and opens it in the slide editor. */
export function createPresentation(name = "") {
    const show = newShow("presentation", name || translateText("new.presentation"))

    const slideId = uid()
    show.slides = { [slideId]: { ...clone(EMPTY_SHOW_SLIDE), group: translateText("tools.slide") } }
    show.layouts[show.settings.activeLayout].slides = [{ id: slideId }]

    openInEditor(show, "default")
}

function newShow(kind: ItemKind, name: string) {
    const show = new ShowObj(false, findCategory(kind, get(categories), get(drawerTabsData).shows?.activeSubTab))
    show.name = checkName(name)
    return show
}

function openInEditor(show: ShowObj, mode: "text_edit" | "default") {
    // add to the open service, after the selected item
    const selectedIndex = get(activeShow)?.index
    const index = selectedIndex === undefined ? undefined : selectedIndex + 1
    history({ id: "UPDATE", newData: { data: show, remember: { project: get(activeProject), index } }, location: { page: "show", id: "show" } })

    if (get(focusMode)) return
    editMode.set(mode)
    activePage.set("edit")
}
