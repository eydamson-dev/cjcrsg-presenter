import { get } from "svelte/store"
import { uid } from "uid"
import { ShowObj } from "../../../../classes/Show"
import { activePage, activeProject, activeShow, categories, drawerTabsData, focusMode } from "../../../../stores"
import { translateText } from "../../../../utils/language"
import { EMPTY_SHOW_SLIDE } from "../../../../values/empty"
import { clone } from "../../../helpers/array"
import { history } from "../../../helpers/history"
import { checkName } from "../../../helpers/show"
import { getItemKind, getKindSettings, type ItemKind } from "../../../library/kinds"
import { makeRoomForItem } from "../../../service/drawerSpace"
import { addToOpenService, openService } from "../../../service/openService"
import { findCategory } from "./itemCategory"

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
    return openShow(show)
}

/** Creates a presentation with one blank slide, and opens it in the slide editor. */
export function createPresentation(name = "") {
    const show = newShow("presentation", name || translateText("new.presentation"))

    const slideId = uid()
    show.slides = { [slideId]: { ...clone(EMPTY_SHOW_SLIDE), group: translateText("tools.slide") } }
    show.layouts[show.settings.activeLayout].slides = [{ id: slideId }]

    openShow(show)
}

function newShow(kind: ItemKind, name: string) {
    const show = new ShowObj(false, findCategory(kind, get(categories), get(drawerTabsData).shows?.activeSubTab))
    show.name = checkName(name)
    // without a category for this kind
    if (getItemKind(show, get(categories)) !== kind) show.settings = getKindSettings(show, kind)
    return show
}

/** The Present page has an editor for the open item. */
function openShow(show: ShowObj) {
    // a template is not a service that "remember" can add to, so it is added after the show is made
    const isTemplate = !!get(openService)?.isTemplate
    // add to the open service, after the selected item
    const selectedIndex = get(activeShow)?.index
    const index = selectedIndex === undefined ? undefined : selectedIndex + 1
    const id = uid()
    history({ id: "UPDATE", newData: { data: show, remember: isTemplate ? undefined : { project: get(activeProject), index } }, oldData: { id }, location: { page: "show", id: "show" } })
    if (isTemplate) addToOpenService({ id })

    if (!get(focusMode)) activePage.set("show")
    return id
}
