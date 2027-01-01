import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ history: vi.fn(), loadAll: vi.fn(), download: vi.fn(), toast: vi.fn(), access: {} as { [key: string]: string }, outputs: [] as any[], current: "scripture" }))
vi.mock("../../stores", () => Object.fromEntries(["activeProject", "activeShow", "editingProjectTemplate", "projects", "projectTemplates", "scriptureSettings", "showsCache", "styles", "templates"].map((id) => [id, writable({})])))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/media", () => ({ downloadOnlineMedia: mocks.download }))
vi.mock("../helpers/output", () => ({ getAllNormalOutputs: () => mocks.outputs }))
vi.mock("../drawer/bible/scripture", () => ({ getScriptureTemplateId: () => mocks.current }))
vi.mock("../library/moveItems", () => ({ loadAll: mocks.loadAll }))
vi.mock("../../utils/common", () => ({ newToast: mocks.toast, wait: () => Promise.resolve() }))
vi.mock("../../utils/profile", () => ({ getAccess: () => mocks.access }))

import * as stores from "../../stores"
import { setTemplateSettings } from "../edit/templateSettings"
import { removeTemplateBackground, setScriptureBackground, setScriptureBackgroundStyle, setTemplateBackground, setTemplateBackgroundStyle } from "./templateBackgrounds"

const { activeProject, activeShow, editingProjectTemplate, projects, scriptureSettings, showsCache, styles, templates } = stores as any
const PICTURE = { type: "media", media: { path: "/new.png", name: "new", type: "image" } } as const
const show = (type: string, data = {}) => ({ settings: { activeLayout: "x" }, slides: { a: { settings: {} } }, layouts: { x: { slides: [{ id: "a" }] } }, media: {}, reference: type ? { type } : undefined, ...data })
const changes = () => mocks.history.mock.calls[0]?.[0].newData

beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(mocks.access).forEach((key) => delete mocks.access[key])
    mocks.outputs = [{ style: "s" }]
    vi.stubGlobal("navigator", { onLine: true })
    templates.set({ scripture: { settings: { overlayId: "o" } }, scripture_2: {}, custom: {}, forced: {}, songs: {} })
    styles.set({ s: { template: "songs", templateScripture_2: "forced", templateScripture_3: "songs" } })
    scriptureSettings.set({ template: "scripture_2" })
    activeProject.set("p")
    editingProjectTemplate.set("")
    projects.set({ p: { shows: [{ id: "john" }, { id: "hymn", type: "show" }, { id: "/a.png", type: "image" }, { id: "john" }, { id: "locked" }] }, old: { shows: [{ id: "older" }] } })
    activeShow.set({ id: "open", type: "show" })
    showsCache.set({ john: show("scripture"), open: show("scripture"), hymn: show(""), older: show("scripture"), locked: show("scripture", { locked: true }) })
})

describe("background for all scripture", () => {
    it("changes the templates and the open service in one step", async () => {
        const before = structuredClone([get(templates), get(showsCache)])
        expect(await setScriptureBackground(PICTURE)).toBe(true)

        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(mocks.loadAll).toHaveBeenCalledWith(["john", "hymn", "locked", "open"])
        expect(Object.keys(changes().templates).sort()).toEqual(["forced", "scripture", "scripture_2"])
        expect(changes().templates.scripture).toEqual({ overlayId: "o", backgroundPath: "/new.png" })
        expect(Object.keys(changes().shows).sort()).toEqual(["john", "open"])
        expect(Object.values<any>(changes().shows.john.media)[0].path).toBe("/new.png")
        expect([get(templates), get(showsCache)]).toEqual(before)
    })
    it("also changes the show on the screen, in the arrangement that is on it", async () => {
        showsCache.update((a: any) => ({ ...a, older: show("scripture", { layouts: { x: { slides: [{ id: "a" }] }, y: { slides: [{ id: "a" }] } } }) }))
        await setScriptureBackground(PICTURE, { showId: "older", layoutId: "y" })

        const { layouts } = changes().shows.older
        expect(layouts.y.slides[0].background).toBeTruthy()
        expect(layouts.x.slides[0].background).toBeFalsy()
    })
    it("changes nothing when it is not allowed", async () => {
        mocks.access.global = "read"
        expect(await setScriptureBackground(PICTURE)).toBe(false)
        expect(mocks.history).not.toHaveBeenCalled()
        expect(mocks.toast).not.toHaveBeenCalled()
    })
    it("leaves the template of the songs, however it is used for scripture", async () => {
        mocks.current = "songs"
        scriptureSettings.set({ template: "custom" })
        styles.set({ s: { template: "songs" }, t: { template: "custom" } })
        mocks.outputs = [{ style: "s" }, { style: "t" }]
        expect(await setScriptureBackground(PICTURE)).toBe(true)
        expect(changes().templates).toEqual({})
        expect(Object.keys(changes().shows).sort()).toEqual(["john", "open"])
        expect(mocks.toast).toHaveBeenCalledWith("toast.background_only_service")
        mocks.current = "scripture"
    })
    it("says why, without a step to undo, when there is no scripture in the service", async () => {
        mocks.current = "songs"
        scriptureSettings.set({ template: "songs" })
        styles.set({ s: { template: "songs" } })
        showsCache.set({})
        expect(await setScriptureBackground(PICTURE)).toBe(true)
        expect(mocks.history).not.toHaveBeenCalled()
        expect(mocks.toast).toHaveBeenCalledWith("toast.background_shared_template")
        mocks.current = "scripture"
    })
})

describe("the style for all scripture", () => {
    beforeEach(() => {
        templates.set({ scripture: { settings: { backgroundPath: "/a.png" } }, scripture_2: {}, custom: {}, forced: {}, songs: { settings: { backgroundPath: "/a.png" } } })
        showsCache.set({ john: show("scripture", { media: { m: { path: "/a.png" } }, layouts: { x: { slides: [{ id: "a", background: "m" }] } } }), open: show("scripture"), hymn: show("") })
    })

    it("changes the templates and the open service that have a picture, as one step while a slider moves", async () => {
        expect(await setScriptureBackgroundStyle({ dim: 30 })).toBe(true)
        expect(changes().templates).toEqual({ scripture: { backgroundPath: "/a.png", backgroundStyle: { dim: 30 } } })
        expect(Object.keys(changes().shows)).toEqual(["john"])
        expect(Object.values<any>(changes().shows.john.media)).toEqual([{ path: "/a.png", style: { dim: 30 } }])

        await setScriptureBackgroundStyle({ dim: 31 })
        await setScriptureBackgroundStyle({ zoom: 120 })
        const keys = mocks.history.mock.calls.map(([a]) => a.location.override)
        expect(keys[0]).toBeTruthy()
        expect(keys[1]).toBe(keys[0])
        expect(keys[2]).not.toBe(keys[0])
    })
    it("keeps two different controls that are changed right after each other", async () => {
        await Promise.all([setScriptureBackgroundStyle({ dim: 30 }), setScriptureBackgroundStyle({ zoom: 120 })])
        expect(mocks.history).toHaveBeenCalledTimes(2)
    })
})

describe("waiting for an online picture", () => {
    const online = (name: string) => ({ type: "media", media: { path: `https://a.com/${name}`, type: "image" } }) as const
    /** The first one is only ready when this is called */
    function delayFirst() {
        let finish = () => {}
        mocks.download.mockImplementation((url: string) => (url.endsWith("first") ? new Promise((resolve) => (finish = () => resolve("/first.png"))) : Promise.resolve("/second.png")))
        return () => finish()
    }

    it("keeps the later choice for a template", async () => {
        const finish = delayFirst()
        const first = setTemplateBackground("custom", online("first"))
        expect(await setTemplateBackground("custom", online("second"))).toBe(true)
        finish()
        expect(await first).toBe(true)
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(changes().templates.custom).toEqual({ backgroundPath: "/second.png" })
    })
    it("keeps the later choice for all scripture", async () => {
        const finish = delayFirst()
        const first = setScriptureBackground(online("first"))
        await setScriptureBackground(online("second"))
        finish()
        expect(await first).toBe(true)
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(changes().templates.scripture.backgroundPath).toBe("/second.png")
    })
    it("counts each template by itself", async () => {
        const finish = delayFirst()
        const first = setTemplateBackground("custom", online("first"))
        await setTemplateBackground("forced", online("second"))
        finish()
        await first
        expect(mocks.history).toHaveBeenCalledTimes(2)
    })
    it("changes scripture that was added meanwhile", async () => {
        const finish = delayFirst()
        const first = setScriptureBackground(online("first"))
        projects.set({ p: { shows: [{ id: "john" }, { id: "older" }] } })
        finish()
        await first
        expect(Object.keys(changes().shows).sort()).toEqual(["john", "older", "open"])
    })
})

describe("background for a template", () => {
    it("saves an online picture first", async () => {
        mocks.download.mockResolvedValueOnce("https://a.com/1").mockResolvedValueOnce("/saved.png")
        expect(await setTemplateBackground("custom", { type: "media", media: { path: "https://a.com/1", type: "image" } })).toBe(true)
        expect(changes()).toEqual({ templates: { custom: { backgroundPath: "/saved.png" } }, shows: {} })
    })
    it("uses the address without internet", async () => {
        vi.stubGlobal("navigator", { onLine: false })
        mocks.download.mockImplementation(async (url: string) => url)
        await setTemplateBackground("custom", { type: "media", media: { path: "https://a.com/1", type: "image" } })
        expect(changes().templates.custom).toEqual({ backgroundPath: "https://a.com/1" })
    })
    it("is one step to undo each time", async () => {
        await setTemplateBackground("custom", PICTURE)
        expect(mocks.history.mock.calls[0][0]).toMatchObject({ id: "BACKGROUNDS", location: { page: "none" } })
        expect(mocks.history.mock.calls[0][0].location.override).toBe(undefined)
    })
    it("does nothing without a template", async () => {
        expect(await setTemplateBackground("missing", PICTURE)).toBe(false)
    })
})

describe("the background in the tools of a template", () => {
    const settings = { backgroundPath: "/a.png", backgroundColor: "#123456" }
    beforeEach(() => templates.set({ custom: { settings }, scripture: { settings }, scripture_2: { settings }, plain: {} }))

    it("changes the style of that template only, also when it is used for scripture", () => {
        expect(setTemplateBackgroundStyle("scripture_2", { dim: 30 })).toBe(true)
        expect(changes()).toEqual({ templates: { scripture_2: { ...settings, backgroundStyle: { dim: 30 } } }, shows: {} })
        expect(mocks.history.mock.calls[0][0].id).toBe("BACKGROUNDS")
    })
    it("stores nothing without a picture or when it can only be read", () => {
        expect(setTemplateBackgroundStyle("plain", { dim: 30 })).toBe(false)
        expect(setTemplateBackgroundStyle("missing", { dim: 30 })).toBe(false)
        mocks.access.global = "read"
        expect(setTemplateBackgroundStyle("custom", { dim: 30 })).toBe(false)
        removeTemplateBackground("custom")
        expect(mocks.history).not.toHaveBeenCalled()
    })
    it("keeps the color when the picture is removed", () => {
        removeTemplateBackground("custom")
        expect(changes().templates.custom).toEqual({ backgroundPath: "", backgroundColor: "#123456" })
    })
    it("has its own step to undo for each control and for the color", () => {
        setTemplateBackgroundStyle("custom", { dim: 30 })
        setTemplateBackgroundStyle("custom", { dim: 31 })
        setTemplateBackgroundStyle("custom", { zoom: 120 })
        setTemplateSettings("custom", { backgroundColor: "#000000" })
        const keys = mocks.history.mock.calls.map(([a]) => a.location.override)
        expect(keys[1]).toBe(keys[0])
        expect(new Set(keys).size).toBe(3)
    })
})
