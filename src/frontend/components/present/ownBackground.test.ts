import { describe, expect, it } from "vitest"
import { hasOwnBackground, isLeftOverBackground, keepOwnColor } from "./ownBackground"

const templates: any = { old: { settings: { backgroundPath: "/template.png", firstSlideTemplate: "first" } }, first: { settings: { backgroundPath: "/first.png" } } }
const song = (media: any, data: any = { background: "m" }, settings: any = {}): any => ({ slides: { a: { settings } }, layouts: { main: { slides: [{ id: "a", ...data }] } }, media: { m: media } })
const isOwn = (show: any, template = "old") => hasOwnBackground(show, "main", template, templates)

describe("a song's own background", () => {
    it("wins when it was chosen for the song", () => {
        expect(isOwn(song({ path: "/own.png" }))).toBe(true)
        expect(isOwn(song({ path: "/own.png" }), "")).toBe(true)
        expect(isOwn(song({ path: "/own.png" }, { children: { b: { background: "m" } } }))).toBe(true)
        expect(isOwn(song({}, {}, { ownBackground: true, color: "red" }))).toBe(true)
    })
    it("is not the one from the template it had", () => {
        expect(isOwn(song({ path: "/template.png" }))).toBe(false)
        expect(isOwn(song({ path: "/first.png" }))).toBe(false)
        expect(isOwn(song({ path: "/other.png", fromTemplate: true }))).toBe(false)
        expect(isOwn(song({ path: "/own.png" }, {}))).toBe(false)
    })
})

describe("a chosen color", () => {
    const after = (oldSettings: any, isKept: boolean) => {
        const slide: any = { settings: { ...oldSettings, color: "template" } }
        keepOwnColor(slide, oldSettings, isKept)
        return slide.settings
    }
    it("is kept, also when it was removed", () => {
        expect(after({ color: "red", ownBackground: true }, true)).toEqual({ color: "red", ownBackground: true })
        expect(after({ ownBackground: true }, true)).toEqual({ ownBackground: true })
    })
    it("is replaced when a presentation gets a template, or when it was never chosen", () => {
        expect(after({ color: "red", ownBackground: true }, false)).toEqual({ color: "template" })
        expect(after({ color: "red" }, true)).toEqual({ color: "template" })
    })
})

describe("the background on the screen, when a slide without one is shown", () => {
    it("goes when it is from another song or scripture", () => {
        expect(isLeftOverBackground({ path: "a.jpg", showId: "before" }, "song")).toBe(true)
        expect(isLeftOverBackground({ path: "a.mp4", showId: "before", loop: false }, "song")).toBe(true)
        expect(isLeftOverBackground({ path: "a.jpg", showId: "temp" }, "song")).toBe(true)
    })

    it("goes when it is from another slide of the same show, but a video that plays once goes on", () => {
        expect(isLeftOverBackground({ path: "a.jpg", showId: "song", loop: true }, "song")).toBe(true)
        expect(isLeftOverBackground({ path: "a.mp4", showId: "song", loop: false }, "song")).toBe(false)
    })

    it("stays when it was started by itself", () => {
        expect(isLeftOverBackground({ path: "a.jpg" }, "song")).toBe(false)
        expect(isLeftOverBackground(null, "song")).toBe(false)
    })
})
