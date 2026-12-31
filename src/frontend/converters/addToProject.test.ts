import { get, writable } from "svelte/store"
import { describe, expect, it, vi } from "vitest"

vi.mock("../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../components/helpers/history", () => ({ history: (data: any) => projects.update((a: any) => ({ ...a, [data.oldData.id]: { shows: data.newData.data } })) }))
vi.mock("../components/helpers/media", () => ({ getFileName: (path: string) => path.split("/").pop(), removeExtension: (name: string) => name.replace(/\.\w+$/, ""), getExtension: () => "", getMediaType: () => "" }))
vi.mock("../components/helpers/show", () => ({ checkName: vi.fn() }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("../utils/common", () => ({ newToast: vi.fn() }))
vi.mock("../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../utils/popup", () => ({ confirmCustom: vi.fn() }))

import * as stores from "../stores"
import { addToProject } from "./project"

const { activeProject, projects } = stores as any

const names = () => (get(projects) as any).service.shows.map((a: any) => a.name)

describe("add files to the service", () => {
    it("puts them where they were dropped, or at the end", () => {
        activeProject.set("service")
        projects.set({ service: { shows: [{ name: "Hymn" }, { name: "Notices" }] } })

        addToProject("ppt", ["/a/Sermon.pptx"], 1)
        addToProject("ppt", ["/a/Last.pptx"])
        expect(names()).toEqual(["Hymn", "Sermon", "Notices", "Last"])
    })

    it("opens the last new one where it is", () => {
        activeProject.set("service")
        projects.set({ service: { shows: [{ name: "Hymn" }, { name: "Notices" }] } })

        addToProject("ppt", ["/a/One.pptx", "/a/Two.pptx"], 1)
        expect(get(stores.activeShow as any)).toMatchObject({ name: "Two", index: 2 })
        addToProject("ppt", ["/a/Last.pptx"])
        expect(get(stores.activeShow as any)).toMatchObject({ name: "Last", index: 4 })
    })
})
