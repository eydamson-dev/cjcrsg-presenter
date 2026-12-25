import { get } from "svelte/store"
import type { ShowRef } from "../../../types/Projects"
import { media, outLocked, outputs, styles } from "../../stores"
import { getMedia, getMediaLayerType, getMediaStyle } from "../helpers/media"
import { getActiveOutputs, setOutput } from "../helpers/output"
import { clearSlide } from "../output/clear"

type ShowItem = Pick<ShowRef, "id" | "type" | "name" | "data"> & { loop?: boolean; muted?: boolean }

const LIVE_INPUTS = ["camera", "screen", "ndi", "omt", "blackmagic", "vdo"]
const SHOWN_AT_ONCE = ["image", "video", "player", "overlay", "effect", ...LIVE_INPUTS]

/** If the whole item is one thing on the screen. The words of a song or the pages of a PDF are picked one by one. */
export const isShownAtOnce = (item: { type?: string } | null) => SHOWN_AT_ONCE.includes(item?.type || "")

/** Puts a picture, video, overlay or something else that is not a song or a presentation on the screen. */
export async function showItem(item: ShowItem) {
    if (get(outLocked)) return
    const { id, type } = item

    if (type === "image" || type === "video") await showMedia(item)
    else if (type === "overlay") setOutput("overlays", id, false, "", true)
    else if (type === "effect") setOutput("effects", id, false, "", true)
    else if (type === "player") {
        // same as in the media tab, the words of a song would cover it
        clearSlide(true)
        setOutput("background", { id, type, muted: false, loop: false, startAt: 0, isStandalone: true })
    } else if (LIVE_INPUTS.includes(type || "")) setOutput("background", { name: item.name, id, cameraGroup: item.data?.groupId, type })
}

export async function showMedia({ id, type, loop, muted }: ShowItem) {
    const located = await getMedia(id)
    if (!located) return

    const outputId = getActiveOutputs(get(outputs), false, true, true)[0]
    const outputStyle = get(styles)[get(outputs)[outputId]?.style || ""]
    const mediaData = get(media)[located.path] || get(media)[id] || located.data || {}
    const mediaStyle = getMediaStyle(mediaData, outputStyle)

    const layerType = getMediaLayerType(located.path, mediaStyle)
    const isBackground = layerType === "background"
    const shouldLoop = typeof loop === "boolean" ? loop : isBackground
    const shouldBeMuted = typeof muted === "boolean" ? muted : isBackground

    const isStandalone = layerType === "foreground" || (!isBackground && (type === "image" || !shouldLoop))
    if (isStandalone) clearSlide(true)

    setOutput("background", { path: located.path, muted: shouldBeMuted, loop: shouldLoop, startAt: 0, type, ...mediaStyle, fit: mediaData.fit || "", isStandalone })
}
