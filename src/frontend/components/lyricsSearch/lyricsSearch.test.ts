import { beforeEach, describe, expect, it, vi } from "vitest"
import type { LyricSearchResult } from "../../../types/Main"

const requestMain = vi.hoisted(() => vi.fn())
vi.mock("../../IPC/main", () => ({ requestMain }))

import { fetchLyrics, filterArtists, getPreviewLines, getSongText, searchSongs } from "./lyricsSearch"

const song = (artist: string): LyricSearchResult => ({ source: "Genius", key: "1", artist, title: "Song" })

beforeEach(() => requestMain.mockReset())

describe("searching", () => {
    it("leaves out blocked artists", () => {
        const songs = [song("Ghost"), song("Mine"), song("Chris Tomlin"), song("")]
        expect(filterArtists(songs, ["Mine"]).map(({ artist }) => artist)).toEqual(["Chris Tomlin", ""])
    })

    it("finds nothing when there is no answer", async () => {
        requestMain.mockResolvedValue(undefined)
        expect(await searchSongs("grace")).toEqual([])
    })

    it("gets the words with the details of the picked song", async () => {
        requestMain.mockResolvedValue({ lyrics: "Words" })
        expect(await fetchLyrics(song("A"))).toEqual({ title: "Song", artist: "A", source: "Genius", lyrics: "Words" })
    })

    it("gives no words when they are missing or blocked", async () => {
        for (const answer of [undefined, { lyrics: "" }, { lyrics: atob("ZnVjaw==") }]) {
            requestMain.mockResolvedValue(answer)
            expect(await fetchLyrics(song("A"))).toBeNull()
        }
    })
})

describe("the preview", () => {
    it("marks the names of the parts, without brackets", () => {
        const lines = getPreviewLines("[Verse 1]\r\nAmazing grace\n\n\n\nChorus:\nBridge over water\n[Chorus] x2\n")
        expect(lines).toEqual([
            { text: "Verse 1", isPartName: true },
            { text: "Amazing grace", isPartName: false },
            { text: "", isPartName: false },
            { text: "Chorus", isPartName: true },
            { text: "Bridge over water", isPartName: false },
            { text: "Chorus x2", isPartName: true }
        ])
    })
})

describe("the text for a song", () => {
    it("has the title and artist first", () => {
        expect(getSongText({ title: "Grace", artist: "John", source: "Letras", lyrics: "Words" })).toBe("Title=Grace\nArtist=John\n\nWords")
        expect(getSongText({ title: "", artist: "", source: "", lyrics: "Words" })).toBe("Words")
    })
})
