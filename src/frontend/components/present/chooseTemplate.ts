import { get } from "svelte/store"
import { activeEdit, activePage, activePopup, activeShow, popupData, showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { getLayoutRef } from "../helpers/show"
import type { ItemKind } from "../library/kinds"
import { storeShow } from "./storeShow"

// The template of a song, and of one slide in a presentation. Scripture has "chooseScriptureTemplate".

/** Opens the window at the folder for this kind of item. */
export function openTemplateWindow(kind: ItemKind, active: string, trigger: (templateId: string) => void) {
    popupData.set({
        active,
        kind,
        allowEmpty: true,
        trigger: (value?: string) => trigger(value || "")
    })
    activePopup.set("select_template")
}

export function editTemplate(templateId: string) {
    activeEdit.set({ type: "template", id: templateId, items: [] })
    activePage.set("edit")
}

/** For the open song. Without a template the slides stay as they are. */
export function setSongTemplate(showId: string, templateId: string) {
    const show = get(showsCache)[showId]
    if (!show || get(activeShow)?.id !== showId) return

    // a song without words has no slides to change yet, and gets the look of the template with its first words
    if (!templateId || !Object.keys(show.slides || {}).length) {
        if ((show.settings?.template || "") !== templateId)
            storeShow(showId, {
                settings: { ...show.settings, template: templateId || null }
            })
        return
    }

    history({
        id: "TEMPLATE",
        newData: { id: templateId, data: { createItems: true }, indexes: [] },
        location: { page: "show" }
    })
}

/** For a slide of the open presentation. The other slides stay as they are. */
export function setSlideTemplate(showId: string, slideId: string, templateId: string) {
    const slide = get(showsCache)[showId]?.slides?.[slideId]
    if (!slide || get(activeShow)?.id !== showId || (slide.settings?.template || "") === templateId) return

    const settings = { ...clone(slide.settings || {}), template: templateId }
    const index = getLayoutRef(showId).findIndex((a) => a.id === slideId)
    if (!templateId || index < 0) {
        history({
            id: "slideStyle",
            oldData: { style: clone(slide.settings || {}) },
            newData: { style: settings },
            location: { page: "edit", show: get(activeShow)!, slide: slideId }
        })
        return
    }

    // the look of the template is given to the slide, the same as when the show is opened, and one undo takes back both
    const getParts = () => {
        const { layouts, media, slides } = get(showsCache)[showId]
        return clone({ layouts, media, slides })
    }
    const setParts = (parts: Partial<ReturnType<typeof getParts>>) => showsCache.update((a) => ({ ...a, [showId]: { ...a[showId], ...parts } }))

    const before = getParts()
    setParts({
        slides: {
            ...before.slides,
            [slideId]: { ...before.slides[slideId], settings }
        }
    })
    history({
        id: "TEMPLATE",
        save: false,
        newData: { id: "", indexes: [index] },
        location: { page: "show" }
    })
    const after = getParts()
    setParts(before)
    history({
        id: "BACKGROUNDS",
        newData: { templates: {}, shows: { [showId]: after } },
        location: { page: "none" }
    })
}
