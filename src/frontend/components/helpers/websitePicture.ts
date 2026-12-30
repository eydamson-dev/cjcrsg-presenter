import { encodeFilePath } from "./media"

type Player = { type?: string; thumbnail?: string; thumbnailUpdated?: number }

/** The still picture the Media tab has made of a website, or empty. The file might not be on this computer. */
export function getWebsitePicture(player: Player | null | undefined): string {
    if (player?.type !== "website" || !player.thumbnail) return ""
    // the same file is written again when the picture is renewed
    return `${encodeFilePath(player.thumbnail)}?v=${player.thumbnailUpdated || 0}`
}
