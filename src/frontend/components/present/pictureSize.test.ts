import { describe, expect, it } from "vitest"
import { getDroppedPictureBox, getMaxPictureHeight } from "./pictureSize"

describe("getMaxPictureHeight", () => {
    it("has room for the full width in a normal window", () => {
        expect(getMaxPictureHeight(755)).toBeGreaterThan(400 * (9 / 16))
    })
    it("gets smaller in a low window", () => {
        expect(getMaxPictureHeight(560)).toBe(149)
    })
    it("is off when there is no room", () => {
        expect(getMaxPictureHeight(400)).toBe(0)
        expect(getMaxPictureHeight(0)).toBe(0)
    })
})

describe("getDroppedPictureBox", () => {
    const slide = { width: 1920, height: 1080 }

    it("keeps the shape of a tall picture", () => {
        expect(getDroppedPictureBox(slide, { width: 1000, height: 2000 })).toEqual({ left: 798, top: 216, width: 324, height: 648 })
    })
    it("keeps the shape of a wide picture", () => {
        expect(getDroppedPictureBox(slide, { width: 4000, height: 1000 })).toEqual({ left: 384, top: 396, width: 1152, height: 288 })
    })
    it("makes a small 16:9 picture large", () => {
        expect(getDroppedPictureBox(slide, { width: 320, height: 180 })).toEqual({ left: 384, top: 216, width: 1152, height: 648 })
    })
    it("uses 16:9 when the size is not known", () => {
        expect(getDroppedPictureBox(slide, null)).toEqual({ left: 384, top: 216, width: 1152, height: 648 })
        expect(getDroppedPictureBox(slide, { width: 0, height: 0 })).toEqual({ left: 384, top: 216, width: 1152, height: 648 })
    })
})
