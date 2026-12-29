import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ history: vi.fn(), loadAll: vi.fn(), download: vi.fn(), access: {} as { [key: string]: string }, outputs: [] as any[], current: "scripture" }))
vi.mock("../../stores", () => Object.fromEntries(["activeProject", "activeShow", "editingProjectTemplate", "projects", "projectTemplates", "scriptureSettings", "showsCache", "styles", "templates"].map((id) => [id, writable({})])))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/media", () => ({ downloadOnlineMedia: mocks.download }))
vi.mock("../helpers/output", () => ({ getAllNormalOutputs: () => mocks.outputs }))
vi.mock("../drawer/bible/scripture", () => ({ getScriptureTemplateId: () => mocks.current }))
vi.mock("../library/moveItems", () => ({ loadAll: mocks.loadAll }))
vi.mock("../../utils/common", () => ({ wait: () => Promise.resolve() }))
vi.mock("../../utils/profile", () => ({ getAccess: () => mocks.access }))

import * as stores from "../../stores"
import { setScriptureBackground, setTemplateBackground } from "./templateBackgrounds"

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
    it("changes nothing when it is not allowed", async () => {
        mocks.access.global = "read"
        expect(await setScriptureBackground(PICTURE)).toBe(false)
        expect(mocks.history).not.toHaveBeenCalled()
    })
})

describe("background for a template", () => {
    it("saves an online picture first", async () => {
        mocks.download.mockResolvedValueOnce("https://a.com/1").mockResolvedValueOnce("/saved.png")
        expect(await setTemplateBackground("custom", { type: "media", media: { path: "https://a.com/1", type: "image" } })).toBe(true)
        expect(changes()).toEqual({ key: "settings", data: { backgroundPath: "/saved.png" } })
    })
    it("uses the address without internet", async () => {
        vi.stubGlobal("navigator", { onLine: false })
        mocks.download.mockImplementation(async (url: string) => url)
        await setTemplateBackground("custom", { type: "media", media: { path: "https://a.com/1", type: "image" } })
        expect(changes().data).toEqual({ backgroundPath: "https://a.com/1" })
    })
    it("is one step to undo each time", async () => {
        await setTemplateBackground("custom", PICTURE)
        expect(mocks.history.mock.calls[0][0].location.override).toBe(undefined)
    })
    it("does nothing without a template", async () => {
        expect(await setTemplateBackground("missing", PICTURE)).toBe(false)
    })
})
