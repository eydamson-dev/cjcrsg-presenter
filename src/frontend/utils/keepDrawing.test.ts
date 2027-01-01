import { describe, expect, it, vi } from "vitest"
import { keepDrawing } from "./keepDrawing"

describe("keepDrawing", () => {
    it("goes on after each part that fails", () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const parts = [
            () => {
                throw new Error("first")
            },
            () => {
                throw new Error("second")
            },
            () => {}
        ]
        expect(keepDrawing(() => parts.shift()?.())).toBe(true)
        expect(parts.length).toBe(0)
    })

    it("stops when it always fails", () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const draw = vi.fn(() => {
            throw new Error("always")
        })
        expect(keepDrawing(draw)).toBe(false)
        expect(draw).toHaveBeenCalledTimes(20)
    })
})
