import { describe, expect, it } from "vitest"
import { changeSource, getEnds, getPlaying, joinLook, litValue, moveEnd, SOUNDS, splitLook, storedEnds, timeText } from "./playingTools"

describe("playing tools", () => {
    it("lights a button only for its own value", () => {
        expect(litValue(SOUNDS, 0.4)).toEqual([0.4])
        expect(litValue(SOUNDS, 0.63)).toEqual([])
    })

    it("uses the value of the file when the item has none", () => {
        expect(getPlaying({}, { volume: 0.63, speed: "0.7", loop: false })).toMatchObject({ volume: 0.63, speed: 0.7, loop: false })
        expect(getPlaying({ volume: 0 }, { volume: 1 }).volume).toBe(0)
    })

    it("writes times as text", () => {
        expect(timeText(4)).toBe("0:04")
        expect(timeText(3725)).toBe("1:02:05")
    })

    it("keeps the two ends a second apart", () => {
        expect(moveEnd({ from: 0, to: 10 }, "from", 30, 15)).toEqual({ from: 9, to: 10 })
        expect(moveEnd({ from: 5, to: 10 }, "to", 0, 15)).toEqual({ from: 5, to: 6 })
        expect(moveEnd({ from: 5, to: 10 }, "to", 99, 15.6)).toEqual({ from: 5, to: 15.6 })
        expect(getEnds(20, 0, 15)).toEqual({ from: 14, to: 15 })
        expect(storedEnds({ from: 4, to: 15 }, 15)).toEqual({ fromTime: 4, toTime: 0 })
    })

    it("keeps the picked filter apart from the colors", () => {
        const filter = joinLook("saturate(0.5)", "warm")
        expect(splitLook(filter)).toEqual({ own: "saturate(0.5)", look: "warm" })
        expect(splitLook("sepia(1)")).toEqual({ own: "", look: "sepia" })
        expect(splitLook("contrast(1.45) saturate(0.75)").look).toBe("normal")
        expect(joinLook("", "normal")).toBe("")
    })

    it("drops what belonged to the old file", () => {
        const item: any = { type: "media", src: "a.mp4", fromTime: 3, cropping: { top: 1 }, fit: "cover" }
        expect(changeSource(item, { src: "b.mp4" })).toEqual({ type: "media", src: "b.mp4", fit: "cover" })
    })
})
