import { Main } from "../../../types/IPC/Main"
import type { LyricSearchResult } from "../../../types/Main"
import { requestMain } from "../../IPC/main"

export type FoundLyrics = { title: string; artist: string; source: string; lyrics: string }
export type PreviewLine = { text: string; isPartName: boolean }

/** The sites can take longer than the usual 15 seconds. */
const MAX_WAIT = 40000

// encoded with btoa()
const blockedWords = ["ZnVjaw==", "Yml0Y2g=", "bmlnZ2E="]
const blockedArtists = ["R2hvc3Q=", "R2VuZXNpcw==", "QUMvREM=", "RGlzdHVyYmVk", "Qm9iIFJpdmVycw==", "Q2FyeSBBbm4gSGVhcnN0"]

/** Empty when nothing is found, or there is no answer. */
export async function searchSongs(title: string, userBlocked: string[] = []): Promise<LyricSearchResult[]> {
    const songs = await requestMain(Main.SEARCH_LYRICS, { artist: "", title }, undefined, MAX_WAIT)
    return filterArtists(songs || [], userBlocked)
}

/** Nothing if the words can't be fetched, or are blocked. */
export async function fetchLyrics(song: LyricSearchResult): Promise<FoundLyrics | null> {
    const data = await requestMain(Main.GET_LYRICS, { song }, undefined, MAX_WAIT)
    const lyrics = data?.lyrics || ""
    if (!lyrics.trim() || hasBlockedWord(lyrics)) return null

    return { title: song.title, artist: song.artist, source: song.source, lyrics }
}

export function filterArtists(songs: LyricSearchResult[], userBlocked: string[] = []) {
    const hidden = blockedArtists.map((artist) => atob(artist))
    return songs.filter(({ artist }) => !(artist && hidden.includes(artist)) && !userBlocked.includes(artist))
}

export function hasBlockedWord(lyrics: string) {
    return blockedWords.some((word) => lyrics.includes(atob(word)))
}

const PART_NAME = /^(verse|chorus|pre-?chorus|post-?chorus|bridge|intro|outro|tag|interlude|refrain|hook|ending|instrumental)(\s*\d+)?(\s*\(?x\s*\d+\)?)?\s*:?$/i
const BRACKETS = /^\[([^\]]+)\]\s*(\(?x\s*\d+\)?)?$/i

/** The words line by line, with the names of the parts marked. */
export function getPreviewLines(lyrics: string): PreviewLine[] {
    const text = lyrics.replace(/\r/g, "").replace(/\n\s*\n(\s*\n)+/g, "\n\n")
    return text
        .trim()
        .split("\n")
        .map((line) => {
            const trimmed = line.trim()
            const bracketed = trimmed.match(BRACKETS)
            if (bracketed) return { text: [bracketed[1], bracketed[2]].filter(Boolean).join(" "), isPartName: true }
            if (PART_NAME.test(trimmed)) return { text: trimmed.replace(/\s*:$/, ""), isPartName: true }
            return { text: line.trimEnd(), isPartName: false }
        })
}

const isPartName = (line: string) => BRACKETS.test(line.trim()) || PART_NAME.test(line.trim())
const plainWords = (part: string) => part.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")

/** Words without any part names would get guessed ones: here only a part that is repeated is a chorus. */
function addPartNames(lyrics: string) {
    const text = lyrics.replace(/\r/g, "").trim()
    if (!text || text.split("\n").some(isPartName)) return lyrics

    const parts = text.split(/\n\s*\n/)
    const words = parts.map(plainWords)
    return parts.map((part, i) => `[${words.indexOf(words[i]) !== words.lastIndexOf(words[i]) ? "chorus" : "verse"}]\n${part}`).join("\n\n")
}

/** The text a song is made from, with the title and artist as its details. */
export function getSongText({ title, artist, lyrics }: FoundLyrics) {
    const details = [title && `Title=${title}`, artist && `Artist=${artist}`].filter(Boolean)
    const intro = details.length ? `${details.join("\n")}\n\n` : ""
    return intro + addPartNames(lyrics)
}
