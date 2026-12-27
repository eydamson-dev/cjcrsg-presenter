import { get, writable } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getKindInfo } from "../../../types/ShowKind"

const mocks = vi.hoisted(() => ({ history: vi.fn(), loadShows: vi.fn(), save: vi.fn(), sync: { isSyncing: false } }))
vi.mock("../../stores", () => ({
    activeProfile: writable(null),
    activeShow: writable(null),
    categories: writable({}),
    contentProviderData: writable({}),
    drawerTabsData: writable({}),
    loadedState: writable([]),
    outputs: writable({}),
    profiles: writable({}),
    saved: writable(true),
    shows: writable({}),
    showsCache: writable({}),
    special: writable({})
}))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/setShow", () => ({ loadShows: mocks.loadShows }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => structuredClone(a) }))
vi.mock("../../utils/save", () => ({ save: mocks.save }))
vi.mock("../../utils/cloudSync", () => mocks.sync)
vi.mock("../../utils/profile", () => ({ getAccess: () => ({}) }))
vi.mock("../../utils/common", () => ({ wait: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)), waitForStore: () => Promise.resolve() }))

import * as stores from "../../stores"
import { isReady, keepCategoriesSplit, planSplits } from "./splitCategories"

const { activeShow, categories, contentProviderData, drawerTabsData, loadedState, outputs, profiles, saved, shows, showsCache, special } = stores as any

let files: { [key: string]: any } = {}
const file = (category: string | null, part = "", data = {}) => ({ name: "", category, settings: {}, slides: part ? { a: { globalGroup: part } } : {}, timestamps: { created: 5, modified: 10, used: null }, ...data })
const toList = (show: any) => ({ name: show.name, category: show.category, timestamps: show.timestamps, ...getKindInfo(show) })

/** The files on the disk, and the list made from them. */
function setFiles(data: { [key: string]: any }) {
    files = data
    shows.set(Object.fromEntries(Object.entries(data).map(([id, show]) => [id, toList(show)])))
}

const songs = (count: number, category: string) => Object.fromEntries([...Array(count)].map((_, i) => [`song${i}`, file(category, "verse")]))
const run = (time = 5000) => vi.advanceTimersByTimeAsync(time)
const inCategory = (id: string) =>
    Object.keys(get(shows) as object)
        .filter((show) => get(shows as any)[show].category === id)
        .sort()

beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    mocks.sync.isSyncing = false
    ;[contentProviderData, outputs, profiles, showsCache, special].forEach((store) => store.set({}))
    activeShow.set(null)
    saved.set(true)
    drawerTabsData.set({ shows: { enabled: true, activeSubTab: "all" } })
    loadedState.set(["synced_settings", "shows"])

    mocks.loadShows.mockImplementation(async (ids: string[]) => showsCache.update((a: any) => ({ ...a, ...Object.fromEntries(ids.filter((id) => files[id]).map((id) => [id, structuredClone(files[id])])) })))
    mocks.save.mockImplementation(async () => {
        Object.assign(files, structuredClone(get(showsCache)))
        saved.set(true)
    })
    // like "handleShows", for a part of a show
    mocks.history.mockImplementation(({ newData }: any) =>
        newData.data.forEach(({ id, show }: any) => {
            showsCache.update((a: any) => ({ ...a, [id]: { ...a[id], ...show } }))
            shows.update((a: any) => ({ ...a, [id]: toList(get(showsCache as any)[id]) }))
        })
    )
})

afterEach(() => {
    categories.set({})
    shows.set({})
    loadedState.set([])
    vi.clearAllTimers()
    vi.useRealTimers()
})

describe("the plan", () => {
    const list = (data: { [key: string]: any }) => Object.fromEntries(Object.entries(data).map(([id, show]) => [id, toList(show)])) as any

    it("splits a mixed one, and gives the others their kind", () => {
        const items = list({ a: file("mixed", "verse"), b: file("mixed"), c: file("songs", "chorus"), d: file("slides") })
        const own = { mixed: { name: "Mixed" }, songs: { name: "Songs" }, slides: { name: "Slides" }, empty: { name: "Empty" } }
        expect(planSplits(items, own)).toEqual([
            { id: "mixed", kind: "presentation", secondId: "mixed_song", items: ["a"] },
            { id: "songs", kind: "song", secondId: null, items: [] },
            { id: "slides", kind: "presentation", secondId: null, items: [] },
            { id: "empty", kind: "presentation", secondId: "empty_song", items: [] }
        ])
    })
    it("keeps the kind of the icon for a mixed one", () => {
        const items = list({ a: file("mixed"), b: file("mixed", "verse", { settings: { editor: "slides" } }) })
        expect(planSplits(items, { mixed: { name: "Mixed", icon: "song" } })).toEqual([{ id: "mixed", kind: "song", secondId: "mixed_presentation", items: ["b"] }])
    })
    it("is empty when there is nothing to do", () => {
        const own = { song: { name: "", icon: "song" }, presentation: { name: "" }, a: { name: "A", kind: "song" as const }, a_presentation: { name: "A", kind: "presentation" as const } }
        expect(planSplits(list({ a: file("a", "verse"), b: file("a_presentation"), c: file(null), d: file("deleted"), e: file("song", "", { settings: { editor: "slides" } }) }), own)).toEqual([])
    })
    it("goes back to the first category from the second one", () => {
        const own = { a: { name: "A", kind: "presentation" as const }, a_song: { name: "A", kind: "song" as const } }
        expect(planSplits(list({ x: file("a_song", "", { settings: { editor: "slides" } }) }), own)).toEqual([{ id: "a_song", kind: "song", secondId: "a", items: ["x"] }])
    })
})

describe("when", () => {
    it("waits for the settings, the list, and the kind of every item", () => {
        const all = ["synced_settings", "shows"]
        expect(isReady({}, all)).toBe(true)
        expect(isReady({}, ["shows"])).toBe(false)
        expect(isReady({}, ["synced_settings"])).toBe(false)
        expect(isReady({ a: { ...toList(file(null)), hasSongParts: undefined } } as any, all)).toBe(false)
    })
    it("starts when everything is loaded", async () => {
        loadedState.set(["synced_settings"])
        categories.set({ mixed: { name: "Mixed" } })
        keepCategoriesSplit()
        await run()
        expect(get(categories)).toEqual({ mixed: { name: "Mixed" } })

        loadedState.set(["synced_settings", "shows"])
        setFiles({ a: file("mixed", "verse"), b: file("mixed") })
        await run()
        expect(Object.keys(get(categories) as object)).toEqual(["mixed", "mixed_song"])
    })
    it("waits for a sync", async () => {
        mocks.sync.isSyncing = true
        categories.set({ empty: { name: "Empty" } })
        keepCategoriesSplit()
        await run()
        expect(get(categories)).toEqual({ empty: { name: "Empty" } })
        mocks.sync.isSyncing = false
        await run(15000)
        expect(Object.keys(get(categories) as object)).toEqual(["empty", "empty_song"])
    })
})

describe("the split", () => {
    it("keeps every item, with the name and look of its category", async () => {
        const look = { name: "Mixed", icon: "fire", action: "x", template: "t", metadata: { display: "first" }, isArchive: true }
        categories.set({ mixed: look })
        setFiles({ a: file("mixed", "verse", { locked: true, private: true, origin: "o" }), b: file("mixed"), c: file(null) })
        keepCategoriesSplit()
        await run()

        expect(get(categories)).toEqual({ mixed: { ...look, kind: "presentation" }, mixed_song: { ...look, kind: "song" } })
        expect(inCategory("mixed")).toEqual(["b"])
        expect(inCategory("mixed_song")).toEqual(["a"])
        expect(Object.keys(get(shows) as object)).toEqual(["a", "b", "c"])

        // in the file too, and only that one
        expect(Object.keys(get(showsCache) as object)).toEqual(["a"])
        expect(get(showsCache as any).a).toEqual({ ...files.a, category: "mixed_song", timestamps: { created: 5, modified: 11, used: null } })
        // no step to undo
        expect(mocks.history.mock.calls.every(([data]) => data.save === false)).toBe(true)
        expect(mocks.history.mock.calls[0][0].newData.data[0].show).toMatchObject({ locked: true, private: true, origin: "o" })
    })

    it("writes nothing the second time", async () => {
        categories.set({ mixed: { name: "Mixed" }, empty: { name: "Empty" } })
        setFiles({ a: file("mixed", "verse"), b: file("mixed") })
        keepCategoriesSplit()
        await run()
        mocks.history.mockClear()

        const changed = vi.fn()
        const stop = [shows, categories, profiles, special, drawerTabsData, contentProviderData, showsCache].map((store) => store.subscribe(changed))
        changed.mockClear()
        keepCategoriesSplit()
        await run(30000)
        expect(changed).not.toHaveBeenCalled()
        expect(mocks.history).not.toHaveBeenCalled()
        stop.forEach((a) => a())
    })

    it("copies who can see it", async () => {
        profiles.set({ p: { name: "P", access: { shows: { mixed: "none", other: "read" } } }, q: { name: "Q", access: {} } })
        contentProviderData.set({ churchApps: { syncCategories: ["mixed"] } })
        categories.set({ mixed: { name: "Mixed" } })
        setFiles({ a: file("mixed", "verse"), b: file("mixed") })
        keepCategoriesSplit()
        await run()
        expect(get(profiles as any).p.access.shows).toEqual({ mixed: "none", other: "read", mixed_song: "none" })
        expect(get(profiles as any).q.access).toEqual({})
        expect(get(contentProviderData as any).churchApps.syncCategories).toEqual(["mixed", "mixed_song"])
    })

    it("does it again for an import and after a sync", async () => {
        categories.set({ mixed: { name: "Mixed" } })
        setFiles({ a: file("mixed", "verse"), b: file("mixed") })
        keepCategoriesSplit()
        await run()

        // another computer still had them in the first one, or in a category without a kind
        files.c = file("mixed", "", { settings: { editor: "lyrics" } })
        files.d = file("mixed", "bridge")
        files.e = file("imported", "verse")
        categories.update((a: any) => ({ ...a, imported: { name: "Imported" } }))
        shows.update((a: any) => ({ ...a, c: toList(files.c), d: toList(files.d), e: toList(files.e) }))
        await run()
        expect(inCategory("mixed_song")).toEqual(["a", "c"])
        // the category has a kind now, and that comes before the content
        expect(inCategory("mixed")).toEqual(["b", "d"])
        expect(get(categories as any).imported.kind).toBe("song")
        expect(Object.keys(get(categories) as object)).toEqual(["mixed", "mixed_song", "imported"])
    })

    it("moves an item in the list when its file can't be read, and stops", async () => {
        categories.set({ mixed: { name: "Mixed" } })
        setFiles({ a: file("mixed", "verse"), b: file("mixed") })
        delete files.a
        keepCategoriesSplit()
        await run(60000)
        expect(inCategory("mixed_song")).toEqual(["a"])
        expect(mocks.history).not.toHaveBeenCalled()
        expect(get(showsCache)).toEqual({})
    })

    it("saves in between when there are many, and keeps the open one loaded", async () => {
        categories.set({ mixed: { name: "Mixed" } })
        setFiles({ ...songs(120, "mixed"), b: file("mixed") })
        activeShow.set({ id: "song0" })
        let most = 0
        const stop = showsCache.subscribe((a: any) => (most = Math.max(most, Object.keys(a).length)))
        keepCategoriesSplit()
        await run(20000)
        stop()

        expect(inCategory("mixed_song").length).toBe(120)
        expect(mocks.save).toHaveBeenCalledTimes(2)
        expect(most).toBeLessThan(100)
        expect(get(showsCache as any).song0).toBeDefined()
        // what is not in the memory is written
        const isRight = (id: string) => (get(showsCache as any)[id] || files[id]).category === "mixed_song"
        expect(Object.keys(songs(120, "")).every(isRight)).toBe(true)
    })

    it("goes on later when saving fails", async () => {
        categories.set({ mixed: { name: "Mixed" } })
        setFiles({ ...songs(60, "mixed"), b: file("mixed") })
        const works = mocks.save.getMockImplementation()!
        mocks.save.mockImplementation(async () => {})
        keepCategoriesSplit()
        await run(4000)
        expect(inCategory("mixed").length).toBe(11)
        expect(get(categories as any).mixed.kind).toBe(undefined)

        mocks.save.mockImplementation(works)
        await run(30000)
        expect(inCategory("mixed")).toEqual(["b"])
        expect(get(categories as any).mixed.kind).toBe("presentation")
    })
})
