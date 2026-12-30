import { describe, expect, it, vi } from "vitest"

vi.mock("./media", () => ({ encodeFilePath: (path: string) => "file://" + path.replace(/ /g, "%20") }))

import { getWebsitePicture } from "./websitePicture"

describe("getWebsitePicture", () => {
    it("gives the address of the picture, new each time it is made", () => {
        const website = { type: "website", thumbnail: "/thumbs/our church.jpg", thumbnailUpdated: 12 }
        expect(getWebsitePicture(website)).toBe("file:///thumbs/our%20church.jpg?v=12")
    })
    it("is empty without a picture, and for other players", () => {
        expect(getWebsitePicture({ type: "website" })).toBe("")
        expect(getWebsitePicture({ type: "youtube", thumbnail: "/thumbs/a.jpg" })).toBe("")
    })
    it("is empty for a website that was removed from Media, where only the copy in the song is left", () => {
        const copy = { type: "website", id: "https://example.org", name: "Our website" }
        expect(getWebsitePicture(copy)).toBe("")
        expect(getWebsitePicture(undefined)).toBe("")
    })
})
