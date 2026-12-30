import { describe, expect, it } from "vitest"
import { changeKeys, getFileValues, getPlayingChange, getSoftLoop, hasOwnPlayingRow, resetPlayingRow } from "./fileTools"
import { litValue, SOUNDS } from "./playingTools"

describe("the tools of a file in the service", () => {
    it("has Auto when nothing is chosen", () => {
        expect(getFileValues({}, {}, "")).toMatchObject({ fit: "", withSong: "" })
        expect(getFileValues({ fit: "cover", videoType: "foreground" }, {}, "foreground")).toMatchObject({ fit: "cover", withSong: "foreground" })

        const file = { fit: "cover", videoType: "background" }
        changeKeys(file, { fit: "", videoType: "" })
        expect(file).toEqual({})
    })

    it("keeps how loud it was when the sound is turned off", () => {
        expect(getPlayingChange({ volume: 0 })).toEqual({ file: {}, item: { muted: true } })
        expect(getPlayingChange({ volume: 0.4 })).toEqual({ file: { volume: 0.4 }, item: { muted: false } })
        expect(getFileValues({ volume: 0.4 }, { muted: true }, "").playing.volume).toBe(0)
        expect(getFileValues({ volume: 0.4 }, {}, "").playing.volume).toBe(0.4)
        // behind the words
        expect(getFileValues({}, {}, "background").playing).toMatchObject({ volume: 0, loop: true })
    })

    it("lights no button for another value", () => {
        const { volume } = getFileValues({ volume: 0.63 }, {}, "").playing
        expect(volume).toBe(0.63)
        expect(litValue(SOUNDS, volume)).toEqual([])
    })

    it("resets only the row Playing", () => {
        const file = { speed: "1.5", volume: 0.4, toTime: 8, filter: "blur(2px)", softLoop: 2 }
        const item = { id: "a.mp4", loop: true, muted: true }
        expect(hasOwnPlayingRow(file, item)).toBe(true)

        const change = resetPlayingRow()
        changeKeys(file, change.file)
        changeKeys(item, change.item)
        expect(file).toEqual({ filter: "blur(2px)", softLoop: 2 })
        expect(item).toEqual({ id: "a.mp4" })
        expect(hasOwnPlayingRow(file, item)).toBe(false)
    })

    it("repeats smoothly over at most half of the video", () => {
        expect(getSoftLoop(5, 6)).toBe(3)
        expect(getSoftLoop(5, 0)).toBe(5)
    })
})
