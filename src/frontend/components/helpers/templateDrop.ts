import { get } from "svelte/store"
import type { SelectIds } from "../../../types/Main"
import { activePopup, alertMessage, showsCache } from "../../stores"
import { newToast } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { chooseScriptureTemplate } from "../bible/scriptureTemplate"
import { storeTypedWords } from "../present/backgroundTarget"
import { setSlideTemplate, setSongTemplate } from "../present/chooseTemplate"
import { getLayoutRef, isSlideLocked } from "./show"

// A template that is dragged to a song, a slide or the verses.

export type DropPlace = "song" | "slide" | "scripture"
export type TemplateTarget = { type: "song"; showId: string } | { type: "slide"; showId: string; index: number } | { type: "scripture" }

const TEMPLATE_WORDS: { [key in DropPlace]: string } = {
    song: "present.drop_song",
    slide: "present.drop_only_slide",
    scripture: "present.drop_scripture"
}

/** The words in the box over a place where something can be dropped. "backgroundSubtitle" is for a place where it depends on what is on the screen. */
export function getDropWords(selectedId: SelectIds | null, place: DropPlace, backgroundSubtitle = "") {
    if (selectedId === "template") return { title: "present.drop_template_here", subtitle: TEMPLATE_WORDS[place] }
    // everything but a color is added to the slide
    if (place === "slide" && selectedId !== "background_color") return { title: "present.drop_add", subtitle: "present.drop_slide" }

    return { title: "present.drop_background", subtitle: backgroundSubtitle || (place === "slide" ? "present.drop_this_slide" : TEMPLATE_WORDS[place]) }
}

/** Says why a show can't be changed, if it can't. */
export function isShowBlocked(showId: string) {
    const show = get(showsCache)[showId]
    const profile = getAccess("shows")
    const isReadOnly = profile.global === "read" || profile[show?.category || ""] === "read"
    if (!show?.locked && !isReadOnly) return false

    alertMessage.set(show?.locked ? "show.locked" : "profile.locked")
    activePopup.set("alert")
    return true
}

export async function applyTemplate(templateId: string, target: TemplateTarget) {
    if (!templateId) return
    if (target.type === "scripture") return chooseScriptureTemplate(templateId)

    const { showId } = target
    if (!get(showsCache)[showId] || isShowBlocked(showId)) return

    if (target.type === "song") {
        // storing them later would undo the template
        storeTypedWords(showId)
        setSongTemplate(showId, templateId)
        return
    }

    const slideId = getLayoutRef(showId)[target.index]?.id
    if (!slideId) return
    if (isSlideLocked(showId, slideId)) return newToast("output.state_locked")

    const show = get(showsCache)[showId]
    if (show.settings?.template === templateId && !show.slides[slideId]?.settings?.template) return newToast("toast.template_applied_globally")

    setSlideTemplate(showId, slideId, templateId)
}
