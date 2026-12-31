import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../../converters/project", () => ({ addToProject: vi.fn(), addProjectItem: vi.fn() }))
vi.mock("../../converters/txt", () => ({ convertText: vi.fn() }))
vi.mock("../../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("../helpers/history", () => ({
    history: ({ newData, oldData }: any) => {
        const remember = newData.remember
        if (!remember) return
        projects.update((a: any) => {
            a[remember.project].shows.splice(remember.index, 0, { id: oldData.id })
            return a
        })
    }
}))
vi.mock("../helpers/setShow", () => ({ convertOldShowValues: vi.fn() }))
vi.mock("../helpers/show", () => ({ checkName: vi.fn() }))
vi.mock("../library/openKind", () => ({ getOpenCategoryFor: () => null, getOpenCategoryForShow: () => null }))
vi.mock("../library/secondCategory", () => ({ getSecondCategory: vi.fn() }))
vi.mock("../../utils/common", () => ({ newToast: vi.fn() }))

import { Main } from "../../../types/IPC/Main"
import { setTempShows } from "../../converters/importHelpers"
import { addToProject } from "../../converters/project"
import { sendMain } from "../../IPC/main"
import * as stores from "../../stores"
import { importInOrder, importToService, sortServiceFiles } from "./importToService"

const { activePopup, activeProject, popupData, projects } = stores as any

const ids = () => (get(projects) as any).service.shows.map((a: any) => a.id)
const shows = (...names: string[]) => names.map((id) => ({ id, show: {} as any }))

beforeEach(() => {
    vi.clearAllMocks()
    activeProject.set("service")
    projects.set({ service: { shows: [{ id: "first" }, { id: "last" }] } })
    activePopup.set(null)
    popupData.set({})
})

describe("sort the files for the service", () => {
    it("knows each kind, with capitals and dots in the path", () => {
        const sorted = sortServiceFiles(["/a.b/x.JPG", "v.mp4", "s.Mp3", "d.PDF", "p.PPTX", "k.key", "t.TXT", "c.cho", "o.OnSong", "n.pro", "/a.txt/noending"])
        expect(sorted.items).toEqual(["/a.b/x.JPG", "v.mp4", "s.Mp3", "d.PDF"])
        expect(sorted.powerPoints).toEqual(["p.PPTX"])
        expect(sorted.presentations).toEqual(["k.key"])
        expect(sorted.texts).toEqual(["t.TXT"])
        expect(sorted.chordPro).toEqual(["c.cho", "o.OnSong"])
        expect(sorted.others).toEqual(["n.pro", "/a.txt/noending"])
    })
})

describe("import into the service", () => {
    it("adds the items, asks once about the PowerPoints and holds the songs back", () => {
        importToService(["a.pptx", "song.txt", "picture.png", "b.ppt"], 1)
        expect(addToProject).toHaveBeenCalledWith(null, ["picture.png"], 1)
        expect(get(activePopup as any)).toBe("import_powerpoint")
        expect(get(popupData as any)).toEqual({ paths: ["a.pptx", "b.ppt"], index: 2, songs: ["song.txt"] })
        expect(sendMain).not.toHaveBeenCalled()
    })

    it("sends the next kind when the one before is in the service", async () => {
        const done = importInOrder(["a.txt", "b.txt", "c.cho"], 1)
        expect(sendMain).toHaveBeenCalledTimes(1)
        expect(sendMain).toHaveBeenLastCalledWith(Main.IMPORT_FILES, { id: "txt", paths: ["a.txt", "b.txt"], service: { index: 1 } })

        setTempShows(shows("a", "b"), { service: { index: 1 } })
        await done
        expect(sendMain).toHaveBeenLastCalledWith(Main.IMPORT_FILES, { id: "chordpro", paths: ["c.cho"], service: { index: 3 } })
    })
})

describe("imported shows", () => {
    it("are all in the service in their order, from the given place", () => {
        setTempShows(shows("a", "b", "c"), { service: { index: 1 } })
        expect(ids()).toEqual(["first", "a", "b", "c", "last"])
    })

    it("are at the end without a place", () => {
        setTempShows(shows("a", "b", "c"), { service: {} })
        expect(ids()).toEqual(["first", "last", "a", "b", "c"])
    })

    it("are not added to the service when imported in the library", () => {
        setTempShows(shows("a", "b", "c"))
        expect(ids()).toEqual(["first", "last"])
    })
})
