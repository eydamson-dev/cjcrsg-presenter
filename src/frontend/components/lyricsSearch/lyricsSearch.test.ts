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
        expect(getSongText({ title: "Grace", artist: "John", source: "Letras", lyrics: "[Bridge]\nWords" })).toBe("Title=Grace\nArtist=John\n\n[Bridge]\nWords")
        expect(getSongText({ title: "", artist: "", source: "", lyrics: "Words" })).toBe("[verse]\nWords")
    })

    const textOf = (lyrics: string) => getSongText({ title: "", artist: "", source: "", lyrics })

    it("has only verses when the words have no part names and nothing repeats", () => {
        const parts = ["The cat sat down\nbeside the door", "A dog ran past\nthe garden wall", "One bird flew low\nacross the field", "The fish swam deep\nbelow the boat"]
        // a part with a name keeps it, so the song maker does not guess "chorus"
        expect(textOf(parts.join("\r\n\r\n"))).toBe(parts.map((part) => `[verse]\n${part}`).join("\n\n"))
    })

    it("makes a repeated part the chorus", () => {
        const text = textOf("The cat sat down\n\nSing it now, sing!\n\nA dog ran past\n\nSing it now sing")
        expect(text).toBe("[verse]\nThe cat sat down\n\n[chorus]\nSing it now, sing!\n\n[verse]\nA dog ran past\n\n[chorus]\nSing it now sing")
    })

    it("keeps the part names of the source", () => {
        for (const lyrics of ["[Verse 1]\nOne\n\nTwo", "One\n\nChorus:\nTwo"]) expect(textOf(lyrics)).toBe(lyrics)
    })
})
