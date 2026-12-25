import { describe, expect, it } from "vitest"
import { getMaxPictureHeight } from "./pictureSize"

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
