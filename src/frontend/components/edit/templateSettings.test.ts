import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ history: vi.fn(), readOnly: false }))
vi.mock("../../stores", () => ({ templates: writable({}) }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => structuredClone(a) }))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../present/templateBackgrounds", () => ({ canChangeTemplate: () => !mocks.readOnly }))

import * as stores from "../../stores"
import { setTemplateSettings } from "./templateSettings"

const { templates } = stores as any
const settings = { mode: "default", maxLinesPerSlide: 2, firstSlideTemplate: "first", createFirstSlide: true }
const stored = (call = 0) => mocks.history.mock.calls[call][0].newData.templates.t

beforeEach(() => {
    vi.clearAllMocks()
    mocks.readOnly = false
    templates.set({ t: { settings: { ...settings } } })
})

describe("settings of a template", () => {
    it("changes one key, keeps the others, and leaves the store to history", () => {
        setTemplateSettings("t", { maxLinesPerSlide: 4 })
        expect(mocks.history.mock.calls[0][0].id).toBe("BACKGROUNDS")
        expect(stored()).toEqual({ ...settings, maxLinesPerSlide: 4 })
        expect(get<any>(templates).t.settings).toEqual(settings)
    })

    it("turns off the empty slide when the first slide is taken away", () => {
        setTemplateSettings("t", { firstSlideTemplate: "" })
        expect(stored()).toEqual({ ...settings, firstSlideTemplate: "", createFirstSlide: false })
    })

    it("stores nothing for a template that can only be read, or when nothing changes", () => {
        setTemplateSettings("t", { maxLinesPerSlide: 2 })
        mocks.readOnly = true
        setTemplateSettings("t", { maxLinesPerSlide: 4 })
        expect(mocks.history).not.toHaveBeenCalled()
    })

    it("has an undo key for each key that is changed", () => {
        setTemplateSettings("t", { maxLinesPerSlide: 4 })
        setTemplateSettings("t", { breakLongLines: 4 })
        const [first, second] = mocks.history.mock.calls.map(([step]) => step.location.override)
        expect(first).toContain("_t_")
        expect(first).not.toBe(second)
    })
})
