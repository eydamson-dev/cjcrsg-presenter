import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../../../../classes/Show", () => ({
    ShowObj: class {
        name = ""
        settings = { activeLayout: "one" }
        layouts = { one: { slides: [] } }
        slides = {}
    }
}))
vi.mock("../../../../utils/language", () => ({ translateText: (key: string) => key }))
vi.mock("../../../../utils/profile", () => ({ getAccess: () => ({}) }))
vi.mock("../../../../utils/common", () => ({ DEFAULT_DRAWER_HEIGHT: 300 }))
vi.mock("../../../helpers/show", () => ({ checkName: (name: string) => name }))
vi.mock("../../../helpers/history", () => ({ history: vi.fn() }))

import * as stores from "../../../../stores"
import { history } from "../../../helpers/history"
import { createSong } from "./newItem"

const { activePage, activeProject, activeShow, categories, drawer, drawerTabsData, editingProjectTemplate, folders, profiles, projects, projectTemplates } = stores as any

// only what matters here of what the real history does
vi.mocked(history).mockImplementation((action: any) => {
    const { newData, oldData, location } = action
    if (location.id === "show") {
        const ref: any = { id: oldData.id, type: "show" }
        const { project, index } = newData.remember || {}
        if (project) {
            projects.update((a: any) => {
                ref.index = index ?? a[project].shows.length
                a[project].shows.splice(ref.index, 0, { id: ref.id })
                return a
            })
        }
        activeShow.set(ref)
        return
    }

    const store = location.id === "project_template" ? projectTemplates : projects
    store.update((a: any) => ({
        ...a,
        [oldData.id]: { ...a[oldData.id], shows: newData.data }
    }))
})

const ids = (store: any, id: string) => get<any>(store)[id].shows.map((a: any) => a.id)

beforeEach(() => {
    categories.set({})
    drawerTabsData.set({})
    drawer.set({ height: 300, stored: null })
    folders.set({})
    profiles.set({})
    activePage.set("show")
    activeProject.set("service")
    editingProjectTemplate.set("")
    projects.set({
        service: { name: "Sunday", parent: "/", shows: [{ id: "a" }, { id: "b" }] }
    })
    projectTemplates.set({ template: { name: "Usual", shows: [{ id: "c" }] } })
    activeShow.set({ id: "a", type: "show", index: 0 })
})

describe("a new song", () => {
    it("is in the service once, after the open item", () => {
        const id = createSong()

        expect(ids(projects, "service")).toEqual(["a", id, "b"])
        expect(ids(projectTemplates, "template")).toEqual(["c"])
    })

    it("made in a template is in the template once, and not in a service", () => {
        editingProjectTemplate.set("template")
        activeShow.set(null)

        const id = createSong()

        expect(ids(projectTemplates, "template")).toEqual(["c", id])
        expect(ids(projects, "service")).toEqual(["a", "b"])
        expect(get(activeShow)).toEqual({ id, type: "show", index: 1 })
    })
})
