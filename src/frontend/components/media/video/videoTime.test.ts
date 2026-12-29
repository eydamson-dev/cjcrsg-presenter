import { expect, it } from "vitest"
import { getLoopedDifference } from "./videoTime"

it("knows that the end is right before the start in a looping video", () => {
    expect(getLoopedDifference(10, 14, 0)).toBe(4)
    expect(getLoopedDifference(0, 99, 0)).toBe(99)
    expect(getLoopedDifference(0, 99, 100)).toBe(1)
    expect(getLoopedDifference(40, 50, 100)).toBe(10)
})
