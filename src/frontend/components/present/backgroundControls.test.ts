import { describe, expect, it } from "vitest"
import type { Media } from "../../../types/Show"
import { canReset, getBackgroundControls, getBackgroundKind, getControlSlide, getResetChange } from "./backgroundControls"

const picture: Media = { path: "/a.jpg", type: "image" }
const video: Media = { path: "/a.mp4" }
const youtube: Media = { id: "abc", type: "player" }

const controlsFor = (media: Media | null) => getBackgroundControls(getBackgroundKind(media))
const REST = ["flip", "dim", "opacity", "blur", "zoom", "contrast", "saturation"]

describe("the controls of a background", () => {
    it("has size and place for a picture", () => {
        expect(controlsFor(picture)).toEqual(["size", "x", "y", ...REST, "look"])
    })
    it("has speed and loop too for a video", () => {
        expect(controlsFor(video)).toEqual(["size", "x", "y", ...REST, "speed", "loop", "look"])
    })
    it("has no loop for the video of all scripture", () => {
        expect(getBackgroundControls("video", true)).not.toContain("loop")
        expect(getBackgroundControls("video", true)).toContain("speed")
    })
    it("has no size or place for a YouTube video or an input", () => {
        expect(controlsFor(youtube)).toEqual([...REST, "look"])
        expect(getBackgroundKind({ path: "rid" }, { rid: {} })).toBe("online")
        expect(controlsFor({ path: "cam", type: "camera" })).toEqual([...REST, "look"])
    })
    it("has none for a color, which has no media", () => {
        expect(controlsFor(null)).toEqual([])
        expect(controlsFor({})).toEqual([])
    })
})

describe("reset", () => {
    it("sets the second row back, and leaves the size and the look", () => {
        expect(getResetChange(getBackgroundControls("picture"))).toEqual({ dim: 0, opacity: 100, blur: 0, zoom: 100, contrast: 100, saturation: 100 })
        expect(getResetChange(getBackgroundControls("video"))).toMatchObject({ speed: 1, loop: true })
    })
    it("is only offered when something in the second row was changed", () => {
        const controls = getBackgroundControls("video")
        expect(canReset({ ...video, style: { size: "fill", look: "sepia" } }, controls)).toBe(false)
        expect(canReset({ ...video, style: { dim: 20 } }, controls)).toBe(true)
        expect(canReset({ ...video, loop: false }, controls)).toBe(true)
    })
})

describe("the slide the values are read from", () => {
    const slides = [{ id: "a", disabled: true }, { id: "b" }, { id: "c" }]

    it("is the first of a song that shows a background", () => {
        expect(getControlSlide(slides, [picture, picture, picture], "all")).toBe(1)
        expect(getControlSlide(slides, [null, null, picture], "all")).toBe(2)
        expect(getControlSlide(slides, [null, null, null], "all")).toBe(1)
        expect(getControlSlide([], [], "all")).toBe(0)
    })
    it("is the open one of the chosen slides, if it shows one", () => {
        expect(getControlSlide(slides, [picture, picture, picture], [0, 2], 2)).toBe(2)
        expect(getControlSlide(slides, [picture, null, null], [0, 2], 2)).toBe(0)
    })
})
