import { describe, expect, it } from "vitest"
import { readLink } from "./onlineLink"

describe("readLink", () => {
    it("finds the video in a YouTube link", () => {
        const video = { type: "youtube", id: "abc-DEF_123" }
        expect(readLink("https://www.youtube.com/watch?v=abc-DEF_123&t=20s")).toEqual(video)
        expect(readLink(" youtu.be/abc-DEF_123?si=xyz ")).toEqual(video)
        expect(readLink("https://m.youtube.com/shorts/abc-DEF_123")).toEqual(video)
        expect(readLink("https://youtube.com/live/abc-DEF_123")).toEqual(video)
    })

    it("finds the video in a Vimeo link", () => {
        expect(readLink("https://vimeo.com/144160599#t=1m30s")).toEqual({ type: "vimeo", id: "144160599" })
    })

    it("opens everything else as a website", () => {
        expect(readLink("example.org/songs")).toEqual({ type: "website", id: "https://example.org/songs" })
        expect(readLink("https://www.youtube.com/playlist?list=PL1234567890")?.type).toBe("website")
        expect(readLink("https://www.youtube.com/@somechurch")?.type).toBe("website")
        expect(readLink("https://notyoutube.com/watch?v=abc-DEF_123")?.type).toBe("website")
    })

    it("knows what is not a link", () => {
        expect(readLink("")).toBeNull()
        expect(readLink("Morning Light")).toBeNull()
        expect(readLink("morning")).toBeNull()
        expect(readLink("file:///home/me/a.html")).toBeNull()
    })
})
