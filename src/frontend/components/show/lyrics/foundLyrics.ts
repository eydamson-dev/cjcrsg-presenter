import { get } from "svelte/store"
import { showsCache } from "../../../stores"
import { getSongText, type FoundLyrics } from "../../lyricsSearch/lyricsSearch"
import { createSong } from "../../main/popups/createShow/newItem"
import { makeRoomForItem } from "../../service/drawerSpace"
import { createLyrics } from "./newLyrics"

/** Fills an empty song with lyrics that are found online. Words that are there already are never replaced. */
export function addFoundLyrics(showId: string, found: FoundLyrics) {
    const show = get(showsCache)[showId]
    if (!show || show.locked || Object.keys(show.slides || {}).length) return

    createLyrics(showId, getSongText(found), found.source.toLowerCase())
}

/** A new song in the open service, like the "New song" button makes, with the found lyrics. */
export function createSongWithLyrics(found: FoundLyrics) {
    const showId = createSong(found.title)
    makeRoomForItem()
    addFoundLyrics(showId, found)
}
