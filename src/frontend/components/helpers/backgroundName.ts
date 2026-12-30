import { getExtension, getFileName, isMediaExtension, removeExtension } from "./media"

type Background = { path?: string; id?: string; name?: string; type?: string | null; data?: any }

/** What a background is called on the screen: never with a file ending, and never the code of an online player. */
export function getBackgroundName(background: Background | null | undefined, players: { [id: string]: { name?: string } }): string {
    if (!background) return ""

    const path = background.path || background.id || ""
    const player = players[background.id || ""] || players[path]
    const name = player?.name || background.data?.name || background.name || ""
    // a name like "St. John's" keeps its dot
    if (name) return name.includes(".") && isMediaExtension(getExtension(name)) ? removeExtension(name) : name

    return background.type === "player" ? "" : removeExtension(getFileName(path))
}
