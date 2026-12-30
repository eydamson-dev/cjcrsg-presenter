import { describe, expect, it } from "vitest"
import { getAppDisplay, getChurchDisplay } from "./churchDisplay"

const monitor = (id: number, x: number, internal = false, width = 1920, height = 1080) => ({ id, internal, bounds: { x, y: 0, width, height } })
const appOn = ({ bounds }: { bounds: { x: number; y: number } }) => ({ x: bounds.x + 100, y: bounds.y + 100, width: 1000, height: 700 })

describe("getChurchDisplay", () => {
    const first = monitor(1, 0)
    const second = monitor(2, 1920)
    const third = monitor(3, 3840)

    it("has none when there is only the app's monitor", () => {
        expect(getChurchDisplay([first], appOn(first))).toBe(null)
        expect(getChurchDisplay([first], appOn(first), "1")).toBe(null)
        expect(getChurchDisplay([], appOn(first))).toBe(null)
    })

    it("is the one without the app, of two", () => {
        expect(getChurchDisplay([first, second], appOn(first))).toBe(second)
        expect(getChurchDisplay([first, second], appOn(second))).toBe(first)
    })

    it("is the first other one, of three", () => {
        expect(getChurchDisplay([first, second, third], appOn(first))).toBe(second)
        expect(getChurchDisplay([first, second, third], appOn(second))).toBe(first)
    })

    it("is the saved one when it is connected", () => {
        expect(getChurchDisplay([first, second, third], appOn(first), "3")).toBe(third)
    })

    it("is another one when the saved one is missing or now has the app", () => {
        expect(getChurchDisplay([first, second, third], appOn(first), "9")).toBe(second)
        expect(getChurchDisplay([first, second], appOn(second), "2")).toBe(first)
    })

    it("takes a projector before a built-in monitor", () => {
        const builtIn = monitor(4, 1920, true)
        expect(getChurchDisplay([first, builtIn, third], appOn(first))).toBe(third)
        expect(getChurchDisplay([first, builtIn], appOn(first))).toBe(builtIn)
        expect(getChurchDisplay([first, builtIn, third], appOn(first), "4")).toBe(builtIn)
    })

    it("works with a monitor at the left", () => {
        const left = monitor(5, -1920)
        expect(getChurchDisplay([first, left], appOn(first))).toBe(left)
        expect(getChurchDisplay([first, left], appOn(left))).toBe(first)
    })

    it("does not take a monitor that shows the same as the app's", () => {
        expect(getChurchDisplay([first, monitor(6, 0)], appOn(first))).toBe(null)
    })
})

describe("getAppDisplay", () => {
    const first = monitor(1, 0)
    const second = monitor(2, 1920)

    it("is the one with most of the window", () => {
        expect(getAppDisplay([first, second], { x: 1700, y: 0, width: 1000, height: 700 })).toBe(second)
        expect(getAppDisplay([first, second], { x: 1300, y: 0, width: 1000, height: 700 })).toBe(first)
    })

    it("is the nearest one when the window is outside", () => {
        expect(getAppDisplay([first, second], { x: 5000, y: 0, width: 1000, height: 700 })).toBe(second)
    })
})
