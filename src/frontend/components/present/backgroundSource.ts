import { get } from "svelte/store"
import type { Selected } from "../../../types/Main"
import type { Media } from "../../../types/Show"
import { media, playerVideos } from "../../stores"
import { getExtension, getFileName, getMediaLayerType, getMediaStyle, getMediaType, isMediaExtension, removeExtension } from "../helpers/media"

/** What can be used as a background: a picture, video, online player, website or input, a color, or nothing at all. */
export type BackgroundSource = { type: "media"; media: Media } | { type: "color"; color: string } | { type: "none" }

const INPUTS = ["camera", "screen", "ndi", "omt", "blackmagic", "vdo"] as const

/** The background for the selected (or dragged) item. Null if it can't be a background. */
export function getBackgroundSource(selected: Selected): BackgroundSource | null {
    const item = selected.data?.[0]
    if (item === undefined || item === null) return null

    if (selected.id === "background_color") return item.color ? { type: "color", color: item.color } : { type: "none" }
    if (selected.id === "media") return getFileSource(item.path || item.id, item.name, item.type)
    if (selected.id === "files") return isMediaExtension(getExtension(item.name)) ? getFileSource(window.api.showFilePath(item), removeExtension(item.name)) : null
    if (selected.id === "player") return getPlayerSource(item)

    const input = INPUTS.find((id) => id === selected.id)
    const path = item.path || item.id
    if (!input || !path) return null
    return { type: "media", media: { path, name: item.name || path, type: input, ...(item.cameraGroup ? { cameraGroup: item.cameraGroup } : {}) } }
}

/** A picture or video, from this computer or online. */
export function getFileSource(path: string | undefined, name = "", knownType = ""): BackgroundSource | null {
    if (!path) return null

    // online pictures might not have any extension
    const type = knownType && knownType !== "media" ? knownType : getMediaType(getExtension(path))
    if (type !== "image" && type !== "video") return null

    const file: Media = { path, name: name || removeExtension(getFileName(path)), type }
    // a background plays over and over without sound
    if (type === "video") Object.assign(file, { muted: true, loop: true })
    // it's shown behind the text, also if the file is set to be shown by itself
    if (getMediaLayerType(path, getMediaStyle(get(media)[path], undefined)) === "foreground") file.videoType = "background"

    return { type: "media", media: file }
}

/** YouTube, Vimeo or a website */
function getPlayerSource(playerId: string): BackgroundSource | null {
    const player = get(playerVideos)[playerId]
    if (!player) return null

    const { type, id, name } = player
    return { type: "media", media: { path: playerId, name: name || id || playerId, type: "player", data: { type, id, name }, muted: true, loop: true } }
}
