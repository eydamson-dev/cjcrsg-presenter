import { get } from "svelte/store"
import { activePopup, activeShow, editingProjectTemplate, projectTemplates } from "../../stores"
import { triggerFunction } from "../../utils/common"
import { openBiblePage } from "../bible/openBible"
import { openDrawer } from "../edit/scripts/edit"
import { history } from "../helpers/history"
import type { ItemKind } from "../library/kinds"
import { switchKind } from "../library/openKind"
import { addFilesToService } from "./addFiles"

// What can be added to a service. The "Add to service" button and the right-click menu both show this list.

export type AddChoice = { id: "song" | "presentation" | "scripture" | "import" | "link" | "placeholder"; icon: string; label: string; tip?: string; add: () => void }

function openLibrary(kind: ItemKind) {
    switchKind(kind)
    openDrawer("shows")
    triggerFunction("drawer_search")
}

/** A place in a service template, to be filled in later. It goes after the selected item. */
function addShowPlaceholder() {
    const id = get(editingProjectTemplate)
    const selectedIndex = get(activeShow)?.index
    const index = selectedIndex === undefined ? get(projectTemplates)[id]?.shows?.length || 0 : selectedIndex + 1
    history({ id: "UPDATE", newData: { key: "shows", index }, oldData: { id }, location: { page: "show", id: "project_show_placeholder" } })
}

export const addChoices: AddChoice[] = [
    { id: "song", icon: "song", label: "start.song", add: () => openLibrary("song") },
    { id: "presentation", icon: "presentation", label: "start.presentation", add: () => openLibrary("presentation") },
    // the Bible has a page of its own, with its own search
    { id: "scripture", icon: "scripture", label: "start.bible_verse", add: () => openBiblePage({ search: "" }) },
    { id: "import", icon: "import", label: "popup.import", add: () => addFilesToService() },
    { id: "link", icon: "web", label: "start.link", tip: "start.link_tip", add: () => activePopup.set("add_link") },
    { id: "placeholder", icon: "slide", label: "new.placeholder", add: addShowPlaceholder }
]

export function isChoiceShown(id: AddChoice["id"], isTemplate: boolean, bibleOn: boolean) {
    if (id === "scripture") return bibleOn
    if (id === "placeholder") return isTemplate
    return true
}

export const getAddChoices = (isTemplate: boolean, bibleOn: boolean) => addChoices.filter(({ id }) => isChoiceShown(id, isTemplate, bibleOn))

export const runAddChoice = (id: AddChoice["id"]) => addChoices.find((a) => a.id === id)?.add()
