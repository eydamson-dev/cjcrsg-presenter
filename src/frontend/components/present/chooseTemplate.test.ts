import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ history: vi.fn() }))
vi.mock("../../stores", () => Object.fromEntries(["activeEdit", "activePage", "activePopup", "activeShow", "popupData", "showsCache"].map((id) => [id, writable({})])))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/show", () => ({
    getLayoutRef: () => [{ id: "first" }, { id: "a" }]
}))
vi.mock("../../utils/language", () => ({
    translateText: (text: string) => text
}))

import * as stores from "../../stores"
import { setSlideTemplate, setSongTemplate } from "./chooseTemplate"

const { activeShow, showsCache } = stores as any
const slides = {
    a: { settings: { color: "#ff0000", template: "header" }, items: [] }
}

beforeEach(() => {
    vi.clearAllMocks()
    activeShow.set({ id: "x" })
    showsCache.set({
        x: { settings: { activeLayout: "main", template: "big" }, slides }
    })
})

describe("the template of a song", () => {
    it("is given like a template that is dropped on it", () => {
        setSongTemplate("x", "small")
        expect(mocks.history).toHaveBeenCalledWith({
            id: "TEMPLATE",
            newData: { id: "small", data: { createItems: true }, indexes: [] },
            location: { page: "show" }
        })
    })
    it("is taken off without a change to the slides", () => {
        setSongTemplate("x", "")
        const { data } = mocks.history.mock.calls[0][0].newData
        expect(data.settings).toEqual({ activeLayout: "main", template: null })
        expect(data.slides).toEqual(slides)
    })
    it("is only remembered while there are no words", () => {
        showsCache.set({
            x: { settings: { activeLayout: "main", template: null }, slides: {} }
        })
        setSongTemplate("x", "")
        expect(mocks.history).not.toHaveBeenCalled()
        setSongTemplate("x", "small")
        expect(mocks.history.mock.calls[0][0].id).toBe("UPDATE")
        expect(mocks.history.mock.calls[0][0].newData.data.settings.template).toBe("small")
    })
    it("does not change another song that was opened meanwhile", () => {
        activeShow.set({ id: "y" })
        setSongTemplate("x", "small")
        expect(mocks.history).not.toHaveBeenCalled()
    })
})

describe("the template of a slide", () => {
    it("is changed, and the other settings stay", () => {
        setSlideTemplate("x", "a", "")
        expect(mocks.history.mock.calls[0][0]).toMatchObject({
            id: "slideStyle",
            newData: { style: { color: "#ff0000", template: "" } },
            location: { slide: "a" }
        })
    })
    it("gives only this slide its look", () => {
        setSlideTemplate("x", "a", "small")
        expect(mocks.history.mock.calls[0][0]).toMatchObject({
            id: "TEMPLATE",
            save: false,
            newData: { id: "", indexes: [1] }
        })
    })
    it("is one step with its look, so one undo takes back both", () => {
        const look = [{ style: "new look" }]
        mocks.history.mockImplementationOnce(() =>
            showsCache.update((a: any) => ({
                x: { ...a.x, slides: { a: { ...a.x.slides.a, items: look } } }
            }))
        )
        setSlideTemplate("x", "a", "small")

        expect(mocks.history).toHaveBeenCalledTimes(2)
        const step = mocks.history.mock.calls[1][0]
        expect(step.id).toBe("BACKGROUNDS")
        expect(step.newData.shows.x.slides.a).toEqual({
            settings: { color: "#ff0000", template: "small" },
            items: look
        })
        // the step remembers the show as it is now
        expect((get(showsCache) as any).x.slides).toEqual(slides)
    })
    it("leaves the look when it is taken off", () => {
        setSlideTemplate("x", "a", "")
        expect(mocks.history).toHaveBeenCalledTimes(1)
    })
    it("is not changed when it is the same, or the slide is removed", () => {
        setSlideTemplate("x", "a", "header")
        setSlideTemplate("x", "b", "small")
        expect(mocks.history).not.toHaveBeenCalled()
    })
})
