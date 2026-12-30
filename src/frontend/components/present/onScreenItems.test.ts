import { describe, expect, it } from "vitest"
import { getOnScreenItems } from "./onScreenItems"

const sources = {
    hasSlide: false,
    hasTimer: false,
    overlays: { clock: { name: "Clock" } },
    effects: {},
    scenes: {},
    audio: {},
    hasMetronome: false,
    getFileLabel: (path: string) => path.split("/").pop() || "",
    getBackgroundName: (background: { name?: string; path?: string; id?: string }) => background.name || (background.path || background.id || "").split("/").pop() || ""
}

describe("getOnScreenItems", () => {
    it("is empty with nothing or only a slide on the screen", () => {
        expect(getOnScreenItems([undefined, {}], sources)).toEqual([])
        expect(getOnScreenItems([{}], { ...sources, hasSlide: true })).toEqual([])
    })

    it("names each thing, with the slide first", () => {
        const items = getOnScreenItems([{ background: { path: "/a/sea.jpg" } as any, overlays: ["clock"] }], { ...sources, hasSlide: true, audio: { "/b/song.mp3": {} } })
        expect(items.map(({ type, name }) => [type, name])).toEqual([
            ["slide", ""],
            ["background", "sea.jpg"],
            ["overlay", "Clock"],
            ["audio", "song.mp3"]
        ])
    })

    it("lists something on two screens once", () => {
        expect(getOnScreenItems([{ overlays: ["clock"] }, { overlays: ["clock"] }], sources)).toHaveLength(1)
    })
})
