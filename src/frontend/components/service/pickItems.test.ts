import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
// these bring in the whole app
vi.mock("../actions/actions", () => ({ runActionId: vi.fn() }))
vi.mock("../../converters/txt", () => ({ similarity: () => 0 }))
vi.mock("../helpers/array", () => ({ sortObjectNumbers: (items: any[], key: string) => [...items].sort((a, b) => b[key] - a[key]) }))

import * as stores from "../../stores"
import { history } from "../helpers/history"
import { removeFromOpenService } from "./openService"
import { getPickList, getServiceItems, getServiceLine } from "./pickItems"

const { activeProfile, activeProject, activeShow, categories, drawerTabsData, editingProjectTemplate, folders, profiles, projects, projectTemplates, textCache } = stores as any

const cats: any = { songs: { name: "Songs" }, old: { name: "Old", isArchive: true }, hidden: { name: "Hidden" }, talks: { name: "Talks" } }
const show = (name: string, category: string, editor: string) => ({ name, category, editor })
const library: any = {
    a: show("Amazing Grace", "songs", "lyrics"),
    b: show("Blessed Assurance", "songs", "lyrics"),
    old: show("Old Grace", "old", "lyrics"),
    hid: show("Hidden Grace", "hidden", "lyrics"),
    talk: show("Grace talk", "talks", "slides")
}
const list: any = Object.entries(library).map(([id, a]: any) => ({ id, ...a }))

beforeEach(() => {
    vi.clearAllMocks()
    categories.set(cats)
    drawerTabsData.set({ shows: { activeSubTab: "old" } })
    textCache.set({})
    profiles.set({})
    folders.set({})
    activeProfile.set(null)
    activeShow.set(null)
    activeProject.set("service")
    editingProjectTemplate.set("")
})

describe("the list", () => {
    const ids = (search: string) => getPickList("song", list, cats, { hidden: "none" }, search).map((a) => a.id)

    it("has only songs, without archived ones and categories without access", () => {
        expect(ids("")).toEqual(["a", "b"])
        expect(ids("g")).toEqual(["a", "b"])
    })

    it("has the best match first after a search", () => {
        textCache.set({ b: "his grace is mine" })
        expect(ids("grace")).toEqual(["a", "b"])
        expect(ids("blessed")).toEqual(["b"])
        expect(ids("qqzz")).toEqual([])
    })
})

describe("in the service", () => {
    it("has the songs, the last one first, each once", () => {
        const refs: any = [{ id: "a" }, { id: "b", type: "show" }, { id: "talk" }, { id: "a" }, { id: "b", type: "image" }, { id: "gone" }]
        expect(getServiceItems(refs, "song", library, cats)).toEqual([
            { id: "a", name: "Amazing Grace" },
            { id: "b", name: "Blessed Assurance" }
        ])
    })

    it("has at most four names", () => {
        const items = (length: number) => Array.from({ length }, (_, i) => ({ id: `${i}`, name: `${i}` }))
        expect(getServiceLine(items(0))).toEqual({ shown: [], more: 0 })
        expect(getServiceLine(items(4))).toEqual({ shown: items(4), more: 0 })
        expect(getServiceLine(items(7))).toEqual({ shown: items(4), more: 3 })
    })
})

describe("taking out of the service", () => {
    const refs = [{ id: "a" }, { id: "b" }, { id: "a" }, { id: "a", type: "image" }]
    const saved = () => vi.mocked(history).mock.calls[0][0] as any

    beforeEach(() => projects.set({ service: { name: "Sunday", parent: "/", shows: refs } }))

    it("takes only the last place of the song", () => {
        activeShow.set({ id: "a", index: 2 })
        expect(removeFromOpenService("a")).toBe(true)
        expect(saved().newData.data).toEqual([{ id: "a" }, { id: "b" }, { id: "a", type: "image" }])
        expect(saved().location.id).toBe("project_key")
        expect(get(activeShow)).toEqual({ id: "a" })
    })

    it("keeps the open item at its place", () => {
        activeShow.set({ id: "a", type: "image", index: 3 })
        removeFromOpenService("a")
        expect(get(activeShow)).toEqual({ id: "a", type: "image", index: 2 })
    })

    it("works in a template", () => {
        editingProjectTemplate.set("template")
        projectTemplates.set({ template: { name: "Usual", shows: refs } })
        removeFromOpenService("a")
        expect(saved().location.id).toBe("project_template")
        expect(saved().oldData).toEqual({ id: "template" })
        expect(saved().newData.data).toHaveLength(3)
    })

    it("does nothing in a service that can only be read", () => {
        activeProfile.set("volunteer")
        profiles.set({ volunteer: { access: { projects: { global: "read" } } } })
        expect(removeFromOpenService("a")).toBe(false)
        expect(history).not.toHaveBeenCalled()
    })
})
