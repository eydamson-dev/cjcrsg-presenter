import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../../converters/project", () => ({ addToProject: vi.fn(), addProjectItem: vi.fn() }))
vi.mock("../../converters/txt", () => ({ convertText: vi.fn() }))
vi.mock("../../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("../helpers/history", () => ({
    history: ({ newData, oldData, location }: any) => {
        // the library import, which knows no service
        if (!oldData) return
        if (location.id === "project_template") {
            projectTemplates.update((a: any) => ({ ...a, [oldData.id]: { shows: newData.data } }))
            return
        }
        library.update((a: any) => ({ ...a, [oldData.id]: newData.data }))
        activeShow.set({ id: oldData.id })
        const remember = newData.remember
        if (!remember || !(get(projects) as any)[remember.project]) return
        projects.update((a: any) => {
            a[remember.project].shows.splice(remember.index, 0, { id: oldData.id })
            return a
        })
    }
}))
vi.mock("../helpers/setShow", () => ({ convertOldShowValues: vi.fn() }))
// numbers a name that is taken, like the real one
vi.mock("../helpers/show", () => ({
    checkName: (name: string, id: string) => {
        const taken = Object.entries((get(library) as any) || {})
            .filter(([other]) => other !== id)
            .map(([, a]: any) => a.name)
        let number = 1
        while (taken.includes(number > 1 ? `${name} ${number}` : name)) number++
        return number > 1 ? `${name} ${number}` : name
    }
}))
vi.mock("../library/openKind", () => ({ getOpenCategoryFor: () => null, getOpenCategoryForShow: () => null }))
vi.mock("../library/secondCategory", () => ({ getSecondCategory: vi.fn() }))
vi.mock("../../utils/common", () => ({ newToast: vi.fn() }))

import { Main } from "../../../types/IPC/Main"
import { forEachFile, setTempShows } from "../../converters/importHelpers"
import { addToProject } from "../../converters/project"
import { sendMain } from "../../IPC/main"
import * as stores from "../../stores"
import { importInOrder, importToService, sortServiceFiles, whenImportEnded } from "./importToService"

const { activePopup, activeProject, activeShow, alertMessage, editingProjectTemplate, popupData, projects, projectTemplates, shows: library } = stores as any

const ids = () => (get(projects) as any).service.shows.map((a: any) => a.id)
const shows = (...names: string[]) => names.map((id) => ({ id, show: { name: id } as any }))
const service = { id: "service" }
const sent = () => vi.mocked(sendMain).mock.calls.at(-1)![1] as any

beforeEach(() => {
    vi.clearAllMocks()
    activeProject.set("service")
    projects.set({ service: { shows: [{ id: "first" }, { id: "last" }] } })
    activePopup.set(null)
    popupData.set({})
    library.set({})
    activeShow.set(null)
    editingProjectTemplate.set(null)
    projectTemplates.set({ sunday: { shows: [{ id: "first" }, { id: "last" }] } })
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
        expect(get(popupData as any)).toEqual({ paths: ["a.pptx", "b.ppt"], service: { id: "service", index: 2 }, songs: ["song.txt"] })
        expect(sendMain).not.toHaveBeenCalled()
    })

    it("sends the next kind when the one before is in the service", async () => {
        const done = importInOrder(["a.txt", "b.txt", "c.cho"], { ...service, index: 1 })
        expect(sendMain).toHaveBeenCalledTimes(1)
        expect(sent()).toEqual({ id: "txt", paths: ["a.txt", "b.txt"], service: { id: "service", index: 1, run: expect.any(String) } })

        setTempShows(shows("a", "b"), { service: sent().service })
        await done
        expect(sent()).toEqual({ id: "chordpro", paths: ["c.cho"], service: { id: "service", index: 3 } })
    })

    it("waits as long as it takes, and goes on when nothing could be converted", async () => {
        vi.useFakeTimers()
        const converted = whenImportEnded("ppt")
        const done = importInOrder(["c.cho"], { ...service, index: 1 }, converted)
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
        expect(sendMain).not.toHaveBeenCalled()

        alertMessage.set("popup.importing")
        activePopup.set("alert")
        setTempShows([], { service: { ...service, index: 1, run: "ppt" } })
        await done
        expect(sent().service.index).toBe(1)
        expect(get(activePopup as any)).toBe(null)
        vi.useRealTimers()
    })

    it("keeps the message about why nothing could be converted", () => {
        alertMessage.set("Invalid format")
        activePopup.set("alert")
        setTempShows([], { service })
        expect(get(activePopup as any)).toBe("alert")
    })

    it("leaves out only the file that can't be converted", () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const converted: number[] = []
        forEachFile([1, 2, 3], (file) => {
            if (file === 2) throw new Error("damaged")
            converted.push(file)
        })
        expect(converted).toEqual([1, 3])
    })
})

describe("imported shows", () => {
    it("are all in the service in their order, from the given place", () => {
        setTempShows(shows("a", "b", "c"), { service: { ...service, index: 1 } })
        expect(ids()).toEqual(["first", "a", "b", "c", "last"])
    })

    it("are at the end without a place", () => {
        setTempShows(shows("a", "b", "c"), { service })
        expect(ids()).toEqual(["first", "last", "a", "b", "c"])
    })

    it("each get their own name", () => {
        const same = ["a", "b"].map((id) => ({ id, show: { name: "Grace" } as any }))
        setTempShows(same, { service })
        expect(Object.values(get(library) as any).map((a: any) => a.name)).toEqual(["Grace", "Grace 2"])
    })

    it("go to the service they were chosen for, when another one is open by now", () => {
        projects.update((a: any) => ({ ...a, other: { shows: [] } }))
        activeProject.set("other")
        activeShow.set({ id: "open", index: 0 })

        setTempShows(shows("a"), { service: { ...service, index: 1 } })
        expect(ids()).toEqual(["first", "a", "last"])
        expect((get(projects) as any).other.shows).toEqual([])
        expect(get(activeShow as any)).toEqual({ id: "open", index: 0 })
    })

    it("land where they were dropped in a service template, also when it is closed by now", () => {
        setTempShows(shows("a", "b"), { service: { id: "sunday", template: true, index: 1 } })
        expect((get(projectTemplates) as any).sunday.shows.map((a: any) => a.id)).toEqual(["first", "a", "b", "last"])
        expect(ids()).toEqual(["first", "last"])
    })

    it("are not added to the service when imported in the library", () => {
        setTempShows(shows("a", "b", "c"))
        expect(ids()).toEqual(["first", "last"])
    })
})
