import { describe, expect, it } from "vitest"
import type { BackgroundSource } from "../present/backgroundSource"
import { changeTemplateBackground, changeTemplateStyle, getTemplateBackground, getTemplateOutBackground, getUsedScriptureTemplates, setTemplateBackgroundPath } from "./templateBackground"

const video: BackgroundSource = { type: "media", media: { path: "/a.mp4", name: "a", type: "video", loop: true, muted: true } }
const youtube: BackgroundSource = { type: "media", media: { path: "rid", name: "Sea", type: "player", loop: true, muted: true } }

describe("background of a template", () => {
    it("reads the old and the new field", () => {
        expect(getTemplateBackground(undefined)).toBe(null)
        expect(getTemplateBackground({ backgroundPath: "" })).toBe(null)
        expect(getTemplateBackground({ backgroundPath: "/a.png" })).toEqual({ path: "/a.png", loop: true, muted: true })
        expect(getTemplateBackground({ backgroundMedia: { path: "cam", type: "camera", cameraGroup: "g" } })).toEqual({ path: "cam", type: "camera", cameraGroup: "g", loop: true, muted: true })
    })
    it("is shown behind the text", () => {
        expect(getTemplateOutBackground({ backgroundPath: "/a.png" })).toEqual({ path: "/a.png", loop: true, muted: true, isStandalone: false })
        expect(getTemplateOutBackground(changeTemplateBackground({}, youtube))).toEqual({ path: "rid", name: "Sea", type: "player", loop: true, muted: true, isStandalone: false })
    })
    it("keeps what the output needs when the online video is removed from the Media tab", () => {
        const data = { type: "youtube", id: "abc12345678", name: "Sea" }
        const source: BackgroundSource = { type: "media", media: { path: "rid", name: "Sea", type: "player", data } }
        expect(getTemplateOutBackground(changeTemplateBackground({}, source))?.data).toEqual(data)
    })
    it("only ever has one of the fields", () => {
        const withVideo = changeTemplateBackground({ backgroundColor: "red", overlayId: "x" }, video)
        expect(withVideo).toEqual({ backgroundColor: "red", overlayId: "x", backgroundPath: "/a.mp4" })
        const withPlayer = changeTemplateBackground(withVideo, youtube)
        expect(withPlayer.backgroundPath).toBe(undefined)
        expect(withPlayer.backgroundMedia?.path).toBe("rid")
        expect(setTemplateBackgroundPath(withPlayer, "/b.png")).toEqual({ backgroundColor: "red", overlayId: "x", backgroundPath: "/b.png" })
        expect(getTemplateBackground(setTemplateBackgroundPath(withPlayer, ""))).toBe(null)
    })
    it("is removed by a color, or by no background", () => {
        const settings = { backgroundColor: "red", backgroundPath: "/a.png" }
        expect(changeTemplateBackground(settings, { type: "color", color: "blue" })).toEqual({ backgroundColor: "blue", clearBackground: true })
        expect(changeTemplateBackground(settings, { type: "none" })).toEqual({ clearBackground: true })
        expect(settings).toEqual({ backgroundColor: "red", backgroundPath: "/a.png" })
    })
})

describe("the style of a template's background", () => {
    it("goes to the output, and is gone with another picture", () => {
        const styled = changeTemplateStyle({ backgroundPath: "/a.png" }, { dim: 40, zoom: 100 })!
        expect(styled).toEqual({ backgroundPath: "/a.png", backgroundStyle: { dim: 40 } })
        expect(getTemplateOutBackground(styled)?.style).toEqual({ dim: 40 })
        expect(changeTemplateStyle(styled, { dim: 0 })).toEqual({ backgroundPath: "/a.png" })
        expect(changeTemplateBackground(styled, video)).toEqual({ backgroundPath: "/a.mp4" })
        expect(setTemplateBackgroundPath(styled, "/b.png")).toEqual({ backgroundPath: "/b.png" })
    })
    it("is nothing without a picture", () => {
        expect(changeTemplateStyle({ backgroundColor: "red" }, { dim: 40 })).toBe(null)
    })
})

describe("templates scripture can use", () => {
    const templates = { scripture: { settings: { firstSlideTemplate: "first" } }, scripture_2: {}, scriptureLT: {}, custom: { settings: { firstSlideTemplate: "plain" } }, first: { settings: { backgroundPath: "/a.png" } }, plain: {}, style: {} }

    it("has all the default ones when one of them is used", () => {
        expect(getUsedScriptureTemplates(templates, "scripture_2", "scripture_2", []).sort()).toEqual(["first", "scripture", "scripture_2"])
    })
    it("has only the chosen one, and those of the outputs", () => {
        expect(getUsedScriptureTemplates(templates, "custom", "style", ["style", "missing"]).sort()).toEqual(["custom", "style"])
        expect(getUsedScriptureTemplates(templates, "scriptureLT", "scriptureLT", [])).toEqual(["scriptureLT"])
    })
})
