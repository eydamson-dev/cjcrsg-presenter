import { get } from "svelte/store"
import { uid } from "uid"
import { ShowObj } from "../../../../classes/Show"
import { activePage, activeProject, activeShow, categories, drawerTabsData, focusMode } from "../../../../stores"
import { translateText } from "../../../../utils/language"
import { EMPTY_SHOW_SLIDE } from "../../../../values/empty"
import { clone } from "../../../helpers/array"
import { history } from "../../../helpers/history"
import { checkName } from "../../../helpers/show"
import { getEditorKind } from "../../../present/itemKind"
import { makeRoomForItem } from "../../../service/drawerSpace"
import { findCategory, type ItemKind } from "./itemCategory"

let lastCreated = 0
/** For the "New song" and "New presentation" buttons, which create right away. */
export function createFromButton(kind: ItemKind, name = "") {
    // a quick double click must not make two
    if (Date.now() - lastCreated < 600) return
    lastCreated = Date.now()

    if (kind === "song") createSong(name)
    else createPresentation(name)
    makeRoomForItem()
}

/** Creates an empty song, and opens it in the lyrics editor. Returns its id. */
export function createSong(name = "") {
    const show = newShow("song", name || translateText("new.song"))
    // without a category for songs
    if (getEditorKind(show, get(categories)) !== "song") show.settings.editor = "lyrics"
    return openShow(show)
}

/** Creates a presentation with one blank slide, and opens it in the slide editor. */
export function createPresentation(name = "") {
    const show = newShow("presentation", name || translateText("new.presentation"))

    const slideId = uid()
    show.slides = { [slideId]: { ...clone(EMPTY_SHOW_SLIDE), group: translateText("tools.slide") } }
    show.layouts[show.settings.activeLayout].slides = [{ id: slideId }]

    if (getEditorKind(show, get(categories)) !== "slides") show.settings.editor = "slides"
    openShow(show)
}

function newShow(kind: ItemKind, name: string) {
    const show = new ShowObj(false, findCategory(kind, get(categories), get(drawerTabsData).shows?.activeSubTab))
    show.name = checkName(name)
    return show
}

/** The Present page has an editor for the open item. */
function openShow(show: ShowObj) {
    // add to the open service, after the selected item
    const selectedIndex = get(activeShow)?.index
    const index = selectedIndex === undefined ? undefined : selectedIndex + 1
    const id = uid()
    history({ id: "UPDATE", newData: { data: show, remember: { project: get(activeProject), index } }, oldData: { id }, location: { page: "show", id: "show" } })

    if (!get(focusMode)) activePage.set("show")
    return id
}
