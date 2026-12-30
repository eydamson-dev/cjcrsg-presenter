import { describe, expect, it } from "vitest"
import { addTime, getBolts, getTime, groupModels } from "./aiModels"
import { MODEL_TIMES } from "./modelTimes"

const both = { fast: "low", long: "high" }

describe("the parts of the list", () => {
    const ids = (groups: ReturnType<typeof groupModels>) => Object.fromEntries(Object.entries(groups).map(([key, models]) => [key, models.map((a) => a.id)]))
    const list = (...models: any[]) => models.map((a) => ({ name: a.id, ...a }))

    it("has each model once, the fastest first and the ones without a time last", () => {
        const models = list({ id: "new", suggested: true }, { id: "glm-5.3", suggested: true }, { id: "step-5", suggested: true }, { id: "big-pickle", free: true, plan: "zen" }, { id: "beam-contributor", free: true, suggested: true }, { id: "grok-4.7" }, { id: "hy4" })
        expect(ids(groupModels(models, "opencode"))).toEqual({ suggested: ["step-5", "glm-5.3", "new"], free: ["beam-contributor", "big-pickle"], more: ["hy4", "grok-4.7"] })
    })

    it("is one list in its own order for another AI", () => {
        expect(ids(groupModels(list({ id: "b" }, { id: "claude-haiku-5-5" }, { id: "a" }), "anthropic"))).toEqual({ suggested: [], free: [], more: ["b", "claude-haiku-5-5", "a"] })
        expect(groupModels([], "ollama")).toEqual({ suggested: [], free: [], more: [] })
    })
})

describe("bolts", () => {
    it("are more for a faster model, and none without a time", () => {
        expect([0.4, 1.6, 1.7, 3, 3.1, 60, 0, undefined].map(getBolts)).toEqual([3, 3, 2, 2, 1, 1, 0, 0])
    })
})

describe("times", () => {
    const model = { id: "deepseek-v4.1-flash-fast", effort: both }

    it("are the measured ones at first, only for OpenCode", () => {
        expect(getTime(model, false, "opencode")).toBe(1.1)
        expect(getTime(model, true, "opencode")).toBe(2)
        expect(getTime({ id: "claude-haiku-5-5" }, false, "anthropic")).toBeUndefined()
        expect(getTime({ id: "big-pickle" }, false, "opencode")).toBeUndefined()
        for (const { fast, long } of Object.values(MODEL_TIMES)) expect(fast > 0 && long !== 0).toBe(true)
    })

    it("are not known for a longer way that was not measured", () => {
        expect(getTime({ id: "glm-5.4", effort: both }, true, "opencode")).toBeUndefined()
        // it has only one way
        expect(getTime({ id: "kimi-k3", effort: { fast: "max" } }, true, "opencode")).toBe(3.8)
    })

    it("are the middle of the last five answers", () => {
        let times = addTime(undefined, "opencode", model.id, false, 9.04)
        expect(getTime(model, false, "opencode", times)).toBe(9)
        for (const seconds of [9, 2, 3.33, 30, 1, 2.5]) times = addTime(times, "opencode", model.id, false, seconds)
        expect(Object.values(times)).toEqual([[2, 3.3, 30, 1, 2.5]])
        expect(getTime(model, false, "opencode", times)).toBe(2.5)
        expect(getTime(model, false, "opencode", addTime(addTime({}, "opencode", model.id, false, 1), "opencode", model.id, false, 2))).toBe(1.5)
    })

    it("are kept for each AI, model and way", () => {
        const times = addTime(addTime({}, "opencode", model.id, true, 7), "custom", "a", false, 0.01)
        expect(getTime(model, true, "opencode", times)).toBe(7)
        expect(getTime(model, false, "opencode", times)).toBe(1.1)
        expect(getTime({ id: "a" }, false, "custom", times)).toBe(0.1)
        expect(getTime({ id: "a" }, false, "ollama", times)).toBeUndefined()
    })
})
