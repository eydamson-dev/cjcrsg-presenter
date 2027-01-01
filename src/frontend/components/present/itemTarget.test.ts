import { writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ store: vi.fn(), history: vi.fn(), access: {} as any, locked: [] as string[] }))
vi.mock("../../stores", () => Object.fromEntries(["overlays", "showsCache", "templates"].map((id) => [id, writable({})])))
vi.mock("../../utils/profile", () => ({ getAccess: (id: string) => mocks.access[id] || {} }))
vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: vi.fn() }))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/show", () => ({ isSlideLocked: (_showId: string, id: string) => mocks.locked.includes(id) }))
vi.mock("./storeShow", () => ({ storeShow: mocks.store }))
vi.mock("./setBackground", () => ({ canChangeShow: (show: any) => !show.locked }))
vi.mock("./templateBackgrounds", () => ({ canChangeTemplate: (id: string) => id === "t" && mocks.access.templates?.global !== "read" }))

import * as stores from "../../stores"
import { canChangeTarget, getTargetItems, getTargetKey, storeTargetItems, type ItemTarget } from "./itemTarget"

const { overlays, showsCache, templates } = stores as any
const slide: ItemTarget = { type: "show", showId: "show", slideId: "s" }
const template: ItemTarget = { type: "template", id: "t" }
const overlay: ItemTarget = { type: "overlay", id: "t" }
const items: any[] = [{ style: "left:1px;" }]

beforeEach(() => {
    vi.clearAllMocks()
    mocks.access = {}
    mocks.locked = []
    showsCache.set({ show: { settings: { template: "x" }, slides: { s: { settings: { template: "x" }, items: [] } } } })
    templates.set({ t: { items } })
    overlays.set({ t: { category: "c", items } })
})

describe("where the items are", () => {
    it("reads them, and has its own key for each place", () => {
        expect([slide, template, overlay].map(getTargetItems)).toEqual([[], items, items])
        expect(getTargetItems({ type: "template", id: "gone" })).toEqual([])
        expect(new Set([slide, template, overlay, { type: "template", id: "u" } as ItemTarget].map(getTargetKey)).size).toBe(4)
    })

    it("stores a slide without the template that would change it back, unless it is kept", () => {
        storeTargetItems(slide, items, "drag")
        expect(mocks.store.mock.calls[0][1]).toEqual({ slides: { s: { settings: {}, items } }, settings: { template: null } })
        expect(mocks.store.mock.calls[0][2]).toBe("drag")
        storeTargetItems(slide, items, "", true)
        expect(mocks.store.mock.calls[1][1].settings).toEqual({ template: "x" })
        expect(mocks.store.mock.calls[1][1].slides.s.settings).toEqual({ template: "x" })
    })

    it("has different undo keys for two templates, and none when there is no drag", () => {
        mocks.access = {}
        templates.set({ t: { items }, u: { items } })
        storeTargetItems(template, items, "drag")
        storeTargetItems(overlay, items, "drag")
        storeTargetItems(template, items)
        const locations = mocks.history.mock.calls.map(([step]) => step.location)
        expect(locations[0].override).not.toBe(locations[1].override)
        expect(locations[2]).toEqual({ page: "none" })
    })

    it("can edit an overlay that is locked to the output", () => {
        overlays.set({ t: { locked: true, items } })
        expect(canChangeTarget(overlay)).toBe(true)
    })

    it("stores nothing when it is gone, locked or can only be read", () => {
        const refused = (target: ItemTarget) => {
            expect(canChangeTarget(target)).toBe(false)
            expect(storeTargetItems(target, items)).toBe(false)
        }
        refused({ type: "template", id: "gone" })
        refused({ type: "overlay", id: "gone" })
        refused({ type: "show", showId: "show", slideId: "gone" })
        mocks.locked = ["s"]
        refused(slide)
        mocks.access = { templates: { global: "read" }, overlays: { c: "read" } }
        refused(template)
        refused(overlay)
        mocks.access = {}
        expect(mocks.history).not.toHaveBeenCalled()
        expect(mocks.store).not.toHaveBeenCalled()
    })
})
