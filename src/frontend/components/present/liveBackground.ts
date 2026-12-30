import { derived, get } from "svelte/store"
import type { Outputs } from "../../../types/Output"
import type { Shows } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { categories, media, outLocked, outputs, showsCache, styles } from "../../stores"
import { newToast } from "../../utils/common"
import { getLiveVerses } from "../bible/showVerses"
import { getMediaStyle } from "../helpers/media"
import { editOut, getActiveOutputs, getAllActiveOutputs, setOutput } from "../helpers/output"
import type { BackgroundSource } from "./backgroundSource"
import { storeTypedWords } from "./backgroundTarget"
import { getHeldOn, isHeldTemplate, releaseScripture } from "./heldEdits"
import { getEditorKind } from "./itemKind"
import { showVersesAgain, updateShownBackground } from "./liveState"
import { canChangeShow, setBackground } from "./setBackground"
import { setScriptureBackground } from "./templateBackgrounds"

// A background that is dropped on the screen (or the verse list beside it) is saved for what is on it.

/** What a background would be saved for. "screen" is saved nowhere. The show is empty for verses from the Bible page. */
export type LiveTarget = { type: "scripture" | "song"; showId: string; layoutId: string } | { type: "presentation"; showId: string; layoutId: string; index: number } | { type: "screen" }

export function getLiveTarget(allOutputs: Outputs = get(outputs), shows: Shows = get(showsCache), allCategories: Categories = get(categories)): LiveTarget {
    const slide = allOutputs[getActiveOutputs(allOutputs, true, true, true)[0]]?.out?.slide
    if (!slide) return { type: "screen" }
    if (slide.id === "temp") return { type: "scripture", showId: "", layoutId: "" }

    const show = shows[slide.id || ""]
    // like a PDF, or a show that was removed
    if (!show) return { type: "screen" }

    const showId = slide.id
    const layoutId = slide.layout || show.settings?.activeLayout || ""
    if (show.reference?.type === "scripture") return { type: "scripture", showId, layoutId }
    if (getEditorKind(show, allCategories) === "song") return { type: "song", showId, layoutId }
    return { type: "presentation", showId, layoutId, index: slide.index ?? 0 }
}

const SUBTITLES: { [key in LiveTarget["type"]]: string } = {
    scripture: "present.drop_scripture",
    song: "present.drop_song",
    presentation: "present.drop_this_slide",
    screen: "present.drop_only_screen"
}

export const liveDropSubtitle = derived([outputs, showsCache, categories], ([allOutputs, shows, allCategories]) => SUBTITLES[getLiveTarget(allOutputs, shows, allCategories).type])

/** Saves the background for what is on the screen, and shows it there at once. */
export async function applyLiveBackground(source: BackgroundSource | null) {
    if (!source) return

    const target = getLiveTarget()
    if (target.type === "screen") return showOnScreen(source)

    if (!(await save(target, source))) return newToast("toast.background_not_changed")
    // it is saved, and the screen stays
    if (get(outLocked)) return

    if (target.type === "scripture" && !target.showId) {
        if (getLiveVerses(get(outputs))) await showVersesAgain(true)
        else releaseScripture()
        return
    }

    // these outputs have their own template for scripture, which is only read when they are drawn
    const templateIds = target.type === "scripture" ? getAllActiveOutputs().flatMap(({ id }) => (getHeldOn(id).some(isHeldTemplate) ? id : [])) : []
    if (target.type === "scripture") releaseScripture()

    // a locked scripture show keeps what it has, also when the template got the new one
    const show = get(showsCache)[target.showId]
    if (!show || !canChangeShow(show)) return

    const outputIds = updateShownBackground(target.showId)
    // a color is part of the slide
    const editedIds = [...new Set([...templateIds, ...(source.type === "color" ? outputIds : [])])]
    if (editedIds.length) editOut(editedIds)
}

/** For the verses in the middle of the Bible page: saves the background for all scripture, and shows it at once, also without verses on the screen. */
export async function applyScriptureBackground(source: BackgroundSource | null) {
    if (!source) return
    if (getLiveTarget().type === "scripture") return applyLiveBackground(source)

    if (!(await saveForScripture(source))) return newToast("toast.background_not_changed")
    if (get(outLocked)) return

    // verses can be shown while it is saved
    if (getLiveVerses(get(outputs))) await showVersesAgain(true)
    // a color is only seen behind words
    else if (source.type === "media") showOnScreen(source)
}

function saveForScripture(source: BackgroundSource, onScreen?: { showId: string; layoutId: string }) {
    // saving it first can take a while
    if (source.type === "media" && source.media.path?.startsWith("http")) newToast("toast.background_preparing")
    return setScriptureBackground(source, onScreen)
}

function save(target: Exclude<LiveTarget, { type: "screen" }>, source: BackgroundSource) {
    if (target.type === "scripture") return saveForScripture(source, target.showId ? target : undefined)

    storeTypedWords(target.showId)
    return setBackground(target.showId, target.type === "presentation" ? [target.index] : "all", source, target.layoutId)
}

/** It is only shown, behind what is on the screen, the way the play button of the Media tab does it. */
function showOnScreen(source: BackgroundSource) {
    if (source.type !== "media" || get(outLocked)) return newToast("toast.background_not_changed")

    const { path = "", name, type, loop, muted, cameraGroup, data, id } = source.media
    const isFile = type === "image" || type === "video"

    getAllActiveOutputs().forEach((output) => {
        const mediaStyle = getMediaStyle(get(media)[path], get(styles)[output.style || ""])
        // an input is found by its id
        const extra = {
            ...(isFile ? {} : { id: id || path }),
            ...(cameraGroup ? { cameraGroup } : {}),
            ...(data ? { data } : {})
        }
        setOutput(
            "background",
            {
                path,
                name,
                type,
                loop: loop !== false,
                muted: muted !== false,
                startAt: 0,
                ...mediaStyle,
                ...extra,
                isStandalone: false
            },
            false,
            output.id
        )
    })
}
