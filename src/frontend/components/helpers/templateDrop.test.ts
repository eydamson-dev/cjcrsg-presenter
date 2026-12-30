import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
    history: vi.fn(),
    toast: vi.fn(),
    scripture: vi.fn(),
    typed: vi.fn(),
    access: {} as any,
    live: vi.fn()
}))
vi.mock("../../stores", () => Object.fromEntries(["activeEdit", "activePage", "activePopup", "activeProject", "activeShow", "alertMessage", "playerVideos", "popupData", "projects", "selected", "showsCache"].map((id) => [id, writable({})])))
vi.mock("../../IPC/main", () => ({ requestMain: vi.fn() }))
vi.mock("../../utils/common", () => ({ newToast: mocks.toast }))
vi.mock("../../utils/profile", () => ({ getAccess: () => mocks.access }))
vi.mock("../bible/scriptureTemplate", () => ({
    chooseScriptureTemplate: mocks.scripture
}))
vi.mock("../present/backgroundTarget", () => ({
    storeTypedWords: mocks.typed
}))
vi.mock("./dropActions", () => ({ dropActions: { live_slide: mocks.live } }))
vi.mock("./history", () => ({ history: mocks.history }))
vi.mock("./media", () => ({ getFileName: vi.fn() }))
vi.mock("./mover", () => ({ addToPos: vi.fn() }))
vi.mock("./select", () => ({ deselect: vi.fn() }))
vi.mock("./show", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return {
        getLayoutRef: () => ["a", "b", "c"].map((id) => ({ id })),
        isSlideLocked: (showId: string, id: string) => !!(get(showsCache) as any)[showId].slides[id].locked
    }
})

import * as stores from "../../stores"
import { ondrop, validateDrop } from "./drop"
import { applyTemplate, getDropWords } from "./templateDrop"

const { activeEdit, activePage, activePopup, activeShow, alertMessage, playerVideos, selected, showsCache } = stores as any
const setShow = (changes: any = {}) =>
    showsCache.set({
        x: {
            settings: { template: "big" },
            slides: { a: {}, b: {}, c: {} },
            ...changes
        }
    })

beforeEach(() => {
    vi.clearAllMocks()
    mocks.access = {}
    activePage.set("show")
    activeEdit.set({ slide: 0 })
    activePopup.set(null)
    activeShow.set({ id: "x" })
    alertMessage.set("")
    setShow()
})

describe("the words in the box", () => {
    it("say what a template is for", () => {
        const title = "present.drop_template_here"
        expect(getDropWords("template", "song")).toEqual({
            title,
            subtitle: "present.drop_song"
        })
        expect(getDropWords("template", "slide")).toEqual({
            title,
            subtitle: "present.drop_only_slide"
        })
        expect(getDropWords("template", "scripture", "present.drop_only_screen")).toEqual({ title, subtitle: "present.drop_scripture" })
    })
    it("are the same as before for a background", () => {
        const title = "present.drop_background"
        expect(getDropWords("media", "song")).toEqual({
            title,
            subtitle: "present.drop_song"
        })
        expect(getDropWords(null, "scripture")).toEqual({
            title,
            subtitle: "present.drop_scripture"
        })
        expect(getDropWords("media", "scripture", "present.drop_only_screen")).toEqual({ title, subtitle: "present.drop_only_screen" })
        expect(getDropWords("background_color", "slide")).toEqual({
            title,
            subtitle: "present.drop_this_slide"
        })
        expect(getDropWords("background_color", "slide", "present.drop_scripture")).toEqual({ title, subtitle: "present.drop_scripture" })
        expect(getDropWords("media", "slide", "present.drop_scripture")).toEqual({
            title: "present.drop_add",
            subtitle: "present.drop_slide"
        })
    })
})

describe("where it can be dropped", () => {
    it("takes templates and backgrounds in the middle and beside the verses", () => {
        for (const id of ["item", "verses_live"]) {
            for (const type of ["template", "media", "files", "camera", "background_color"] as const) expect(validateDrop(id, type)).toBe(true)
            expect(validateDrop(id, "audio")).toBe(false)
        }
    })
    it("takes a website as a background", () => {
        playerVideos.set({ site: { type: "website" } })
        selected.set({ id: "player", data: ["site"] })
        expect(validateDrop("item", "player")).toBe(true)
        expect(validateDrop("verses_live", "player")).toBe(true)
    })
    it("takes no template on the pictures of the outputs", () => {
        expect(validateDrop("background_live", "template")).toBe(false)
        expect(validateDrop("background", "template")).toBe(false)
    })
    it("takes only templates on the right", () => {
        for (const id of ["live_song", "live_slide"]) {
            expect(validateDrop(id, "template")).toBe(true)
            expect(validateDrop(id, "files")).toBe(false)
        }
    })
    it("takes a template on a slide, and not on an overlay or the stage", () => {
        expect(validateDrop("edit", "template")).toBe(true)
        activePage.set("edit")
        activeEdit.set({ type: "overlay", id: "o" })
        expect(validateDrop("edit", "template")).toBe(false)
        activePage.set("stage")
        expect(validateDrop("edit", "template")).toBe(false)
    })
    it("finds the small slide under the mouse", async () => {
        selected.set({ id: "template", data: ["small"] })
        const event = (index: string | null) => ({
            target: {
                closest: (query: string) => (query === "[data-live-index]" && index ? { getAttribute: () => index } : null)
            }
        })
        await ondrop(event("1"), "live_slide")
        await ondrop(event(null), "live_slide")
        expect(mocks.live.mock.calls.map(([{ drop }]) => drop.index)).toEqual([1, undefined])
    })
})

describe("a dropped template", () => {
    it("is only for the slide it is dropped on", () => {
        applyTemplate("small", { type: "slide", showId: "x", index: 1 })
        expect(mocks.history.mock.calls.map(([a]) => a)).toMatchObject([
            { id: "TEMPLATE", save: false, newData: { id: "", indexes: [1] } },
            {
                id: "BACKGROUNDS",
                newData: {
                    shows: {
                        x: {
                            slides: { a: {}, b: { settings: { template: "small" } }, c: {} }
                        }
                    }
                }
            }
        ])
    })
    it("is for all slides of a song, after the typed words are stored", () => {
        applyTemplate("small", { type: "song", showId: "x" })
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(mocks.history.mock.calls[0][0]).toMatchObject({
            id: "TEMPLATE",
            newData: { id: "small", indexes: [] }
        })
        expect(mocks.typed.mock.invocationCallOrder[0]).toBeLessThan(mocks.history.mock.invocationCallOrder[0])
    })
    it("is for all scripture", () => {
        applyTemplate("small", { type: "scripture" })
        expect(mocks.scripture).toHaveBeenCalledWith("small")
        expect(mocks.history).not.toHaveBeenCalled()
    })
    it("changes nothing when it is locked, and says so", () => {
        setShow({ locked: true })
        applyTemplate("small", { type: "song", showId: "x" })
        applyTemplate("small", { type: "slide", showId: "x", index: 1 })
        expect(get(alertMessage)).toBe("show.locked")
        expect(get(activePopup)).toBe("alert")

        setShow({ slides: { a: {}, b: { locked: true }, c: {} } })
        applyTemplate("small", { type: "slide", showId: "x", index: 1 })
        expect(mocks.toast).toHaveBeenCalledWith("output.state_locked")
        expect(mocks.history).not.toHaveBeenCalled()
        expect(mocks.typed).not.toHaveBeenCalled()
    })
    it("changes nothing when the profile can only read, and says so", () => {
        mocks.access = { global: "read" }
        applyTemplate("small", { type: "song", showId: "x" })
        expect(get(alertMessage)).toBe("profile.locked")
        expect(mocks.history).not.toHaveBeenCalled()
    })
    it("says when the slide has it already from the whole presentation", () => {
        applyTemplate("big", { type: "slide", showId: "x", index: 1 })
        expect(mocks.toast).toHaveBeenCalledWith("toast.template_applied_globally")
        expect(mocks.history).not.toHaveBeenCalled()

        // it has its own one, which is changed
        setShow({
            slides: { a: {}, b: { settings: { template: "small" } }, c: {} }
        })
        applyTemplate("big", { type: "slide", showId: "x", index: 1 })
        expect(mocks.history).toHaveBeenCalled()
    })
    it("changes nothing on a slide that was removed", () => {
        applyTemplate("small", { type: "slide", showId: "x", index: 7 })
        expect(mocks.history).not.toHaveBeenCalled()
    })
})
