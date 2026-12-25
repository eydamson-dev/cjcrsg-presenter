import type { PlayerVideo } from "../../../types/Tabs"
import { getVimeoData, getYouTubeData, trimPlayerId } from "../drawer/player/playerHelper"
import { getWebsiteDomain, normalizeWebsiteUrl } from "../helpers/websiteUrl"

export interface OnlineLink {
    type: NonNullable<PlayerVideo["type"]>
    /** the video id, or the address of a website */
    id: string
}

/** Finds out what a pasted link is. Returns null if it isn't a link. */
export function readLink(value: string): OnlineLink | null {
    const link = value.trim()
    if (!link || /\s/.test(link)) return null

    const url = normalizeWebsiteUrl(link)
    const host = getWebsiteDomain(url)
    if (!/^https?:/i.test(url) || !/[^.]\.[^.]/.test(host)) return null

    if (isHost(host, "youtu.be") || isHost(host, "youtube.com")) {
        const id = trimPlayerId(url, "youtube")
        // a channel or a playlist opens as a website
        if (/^[\w-]{11}$/.test(id) && url.includes(id)) return { type: "youtube", id }
    }
    if (isHost(host, "vimeo.com")) {
        const id = trimPlayerId(url, "vimeo")
        if (/^\d+$/.test(id)) return { type: "vimeo", id }
    }

    return { type: "website", id: url }
}

const isHost = (host: string, name: string) => host === name || host.endsWith("." + name)

const DEFAULT_NAMES = { youtube: "YouTube", vimeo: "Vimeo" }
const NAME_TIMEOUT = 4000
/** The title of the video, if the internet is quick enough. */
export async function getLinkName({ type, id }: OnlineLink) {
    if (type === "website") return getWebsiteDomain(id)

    const loadName = (type === "youtube" ? getYouTubeData(id) : getVimeoData(id)).then((a) => a.name)
    const name = await Promise.race([loadName, new Promise<string>((resolve) => setTimeout(() => resolve(""), NAME_TIMEOUT))])
    return name || DEFAULT_NAMES[type]
}
