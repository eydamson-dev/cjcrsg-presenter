import { get } from "svelte/store"
import { activePopup, activeShow, editingProjectTemplate, popupData, projectTemplates } from "../../stores"
import { getAccess } from "../../utils/profile"
import { openBiblePage } from "../bible/openBible"
import { history } from "../helpers/history"
import type { ItemKind } from "../library/kinds"
import { createFromButton } from "../main/popups/createShow/newItem"
import { addFilesToService } from "./addFiles"

// What can be added to a service. For the "Add to service" button and the right-click menu.

export type AddChoice = { id: "song" | "presentation" | "new_song" | "new_presentation" | "scripture" | "import" | "link" | "placeholder"; icon: string; label: string; tip?: string; add: () => void }

function pickItem(kind: ItemKind) {
    popupData.set({ kind })
    activePopup.set("pick_items")
}

/** A place in a service template, to be filled in later. It goes after the selected item. */
function addShowPlaceholder() {
    const id = get(editingProjectTemplate)
    const selectedIndex = get(activeShow)?.index
    const index = selectedIndex === undefined ? get(projectTemplates)[id]?.shows?.length || 0 : selectedIndex + 1
    history({ id: "UPDATE", newData: { key: "shows", index }, oldData: { id }, location: { page: "show", id: "project_show_placeholder" } })
}

export const addChoices: AddChoice[] = [
    { id: "song", icon: "song", label: "start.song", add: () => pickItem("song") },
    { id: "presentation", icon: "presentation", label: "start.presentation", add: () => pickItem("presentation") },
    // the Bible has a page of its own, with its own search
    { id: "scripture", icon: "scripture", label: "start.bible_verse", add: () => openBiblePage({ search: "" }) },
    { id: "import", icon: "import", label: "popup.import", add: () => addFilesToService() },
    { id: "link", icon: "web", label: "start.link", tip: "start.link_tip", add: () => activePopup.set("add_link") },
    { id: "placeholder", icon: "slide", label: "new.placeholder", add: addShowPlaceholder }
]

// right-click makes a new one right away, the button picks one that exists
export const rightClickChoices: AddChoice[] = [{ id: "new_song", icon: "song", label: "new.song", add: () => createFromButton("song") }, { id: "new_presentation", icon: "presentation", label: "new.presentation", add: () => createFromButton("presentation") }, ...addChoices.filter(({ id }) => id !== "song" && id !== "presentation")]

export function isChoiceShown(id: AddChoice["id"], isTemplate: boolean, bibleOn: boolean) {
    if (id === "scripture") return bibleOn
    if (id === "placeholder") return isTemplate
    // a profile that can only read songs and presentations can not make one
    if (id === "new_song" || id === "new_presentation") return !["read", "none"].includes(getAccess("shows").global)
    return true
}

export const getAddChoices = (isTemplate: boolean, bibleOn: boolean) => addChoices.filter(({ id }) => isChoiceShown(id, isTemplate, bibleOn))

export const runAddChoice = (id: AddChoice["id"]) => [...addChoices, ...rightClickChoices].find((a) => a.id === id)?.add()
