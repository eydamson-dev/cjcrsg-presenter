import { get } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ShowList } from "../../../types/Show"

const requestMain = vi.hoisted(() => vi.fn())
vi.mock("../../IPC/main", () => ({ requestMain, sendMain: vi.fn() }))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activeDrawerTab: writable("shows"),
        activeTagFilter: writable([]),
        audioFolders: writable({}),
        audioPlaylists: writable({}),
        categories: writable({}),
        drawerTabsData: writable({}),
        effectsLibrary: writable([]),
        media: writable({}),
        mediaFolders: writable({}),
        overlayCategories: writable({}),
        overlays: writable({}),
        scriptures: writable({}),
        showsCache: writable({}),
        sortedShowsList: writable([]),
        special: writable({})
    }
})
const access = vi.hoisted(() => ({}) as { [key: string]: { [key: string]: string } })
vi.mock("../../utils/profile", () => ({ getAccess: (id: string) => access[id] || {} }))
vi.mock("../../utils/search", () => {
    const formatSearch = (value: string, removeSpaces = false) =>
        value
            .toLowerCase()
            .replace(/[-_."<>]/g, "")
            .replace(/\s+/g, removeSpaces ? "" : " ")
    const tokenize = (value: string) => value.toLowerCase().split(/\s+/).filter(Boolean)
    const showSearch = (query: string, shows: ShowList[]) => shows.filter((show) => formatSearch(show.name).includes(query))
    return { formatSearch, tokenize, showSearch }
})
vi.mock("../helpers/media", () => {
    const getExtension = (path: string) => path.split("?")[0].split(".").pop()!.toLowerCase()
    const getFileName = (path: string) => path.split("/").pop()!
    const getMediaType = (extension: string) => (extension === "mp3" ? "audio" : extension === "mp4" ? "video" : "image")
    return { getExtension, getFileName, getMediaType }
})
vi.mock("../helpers/array", () => ({
    keysToID: (object: any) => Object.entries(object).map(([id, value]: any) => ({ ...value, id })),
    sortByName: (list: any[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))
}))

import * as stores from "../../stores"
import { alsoFound, findByName, getRowsInView, getSearchFolders, keepSearch, markQuery, matchesName, SEARCH_DEPTH, searchOtherTabs, takeKeptSearch } from "./alsoFound"

const TYPING_TIME = 200
const FOLDER_TIME = 5000

const files = (...names: string[]) => Object.fromEntries(names.map((name) => [`/f/${name}`, { isFolder: false, path: `/f/${name}`, name }]))
const found = () => get(alsoFound).groups.map(({ tab, items }) => `${tab}: ${items.map((item) => item.name).join(", ")}`)
const search = async (tab: string, value: string) => {
    searchOtherTabs(tab, value)
    await vi.advanceTimersByTimeAsync(TYPING_TIME)
}

let folderId = 0
beforeEach(() => {
    vi.useFakeTimers()
    Object.keys(access).forEach((id) => delete access[id])
    requestMain.mockReset()
    requestMain.mockImplementation(async (_id: string, { path }: { path: string[] }) => (path[0].startsWith("/audio") ? files("Amazing grace.mp3", "grace.txt", "grace.jpg") : files("Grace testimony.mp4", "grace-background.jpg", "grace.mp3", "grace.pdf")))

    // other folders every time, so nothing is left from the last test
    folderId++
    stores.mediaFolders.set({ a: { name: "", icon: "", path: `/media${folderId}` } } as any)
    stores.audioFolders.set({ a: { name: "", icon: "", path: `/audio${folderId}` } } as any)
    stores.categories.set({ song: { name: "", icon: "song" }, presentation: { name: "", icon: "presentation" }, old: { name: "", icon: "", isArchive: true } } as any)
    stores.sortedShowsList.set([
        { id: "1", name: "Amazing grace", category: "song" },
        { id: "2", name: "Saved by grace", category: "presentation" },
        { id: "3", name: "Old grace", category: "old" }
    ] as any)
    stores.overlays.set({ o: { name: "Grace banner", category: null } } as any)
    stores.scriptures.set({ kjv: {} } as any)
    stores.media.set({})
    stores.effectsLibrary.set([])
    stores.audioPlaylists.set({})
    stores.drawerTabsData.set({ shows: { enabled: true, activeSubTab: "all" } } as any)
    stores.special.set({})
})
afterEach(() => {
    vi.useRealTimers()
})

describe("groups", () => {
    const tabs = () => get(alsoFound).groups.map(({ tab }) => tab)

    it("are in the order of the tabs, without the open one", async () => {
        await search("calendar", "grace")
        expect(found()).toEqual(["songs: Amazing grace", "presentations: Saved by grace", "media: Grace testimony.mp4, grace-background.jpg", "audio: Amazing grace.mp3", "overlays: Grace banner"])
        await search("media", "grace")
        expect(tabs()).toEqual(["songs", "presentations", "audio", "overlays"])
    })

    it("have the other of songs and presentations first, when one is open", async () => {
        await search("shows", "grace")
        expect(tabs()).toEqual(["songs", "media", "audio", "overlays"])
        expect(get(alsoFound).lyrics).toBe(false)

        stores.special.set({ libraryTab: "song" })
        await search("shows", "grace")
        expect(found()[0]).toBe("presentations: Saved by grace")
        expect(tabs()).toEqual(["presentations", "media", "audio", "overlays"])
        expect(get(alsoFound).lyrics).toBe(true)
    })

    it("have the rest of the open one after the other, when its category leaves some out", async () => {
        stores.categories.set({ own: { name: "", icon: "song", kind: "song" } } as any)
        stores.sortedShowsList.set([
            { id: "1", name: "Amazing grace", category: "own" },
            { id: "2", name: "Saved by grace", category: null },
            { id: "3", name: "Grace alone", category: null, editor: "lyrics" }
        ] as any)
        stores.special.set({ libraryTab: "song" })
        stores.drawerTabsData.set({ shows: { enabled: true, activeSubTab: "own" } } as any)
        await search("shows", "grace")
        expect(found().slice(0, 2)).toEqual(["presentations: Saved by grace", "songs: Grace alone"])
    })

    it("are left out when empty", async () => {
        await search("shows", "testimony")
        expect(found()).toEqual(["media: Grace testimony.mp4"])
        await search("shows", "zzz")
        expect(get(alsoFound)).toMatchObject({ query: "zzz", groups: [], bible: true, online: true })
    })

    it("need two letters", async () => {
        await search("calendar", "grace")
        await search("calendar", "g")
        expect(get(alsoFound)).toEqual({ query: "", groups: [], bible: false, online: false, lyrics: false })
    })

    it("follow the profile and the tabs that are off", async () => {
        access.shows = { song: "none" }
        access.audio = { global: "none" }
        access.scripture = { global: "none" }
        stores.drawerTabsData.set({ media: { enabled: false, activeSubTab: "all" } } as any)
        await search("calendar", "grace")
        expect(found()).toEqual(["presentations: Saved by grace", "overlays: Grace banner"])
        expect(get(alsoFound)).toMatchObject({ bible: false, online: false })
    })
})

describe("folders", () => {
    it("ignore the answer of an older search", async () => {
        const answers: ((data: any) => void)[] = []
        requestMain.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
        await search("calendar", "testimony")
        await search("calendar", "background")
        expect(found()).toEqual([])

        answers.forEach((answer) => answer(files("Grace testimony.mp4", "grace-background.jpg")))
        await vi.advanceTimersByTimeAsync(0)
        expect(requestMain).toHaveBeenCalledTimes(2)
        expect(get(alsoFound).query).toBe("background")
        expect(found()).toEqual(["media: grace-background.jpg"])
    })

    it("are read with the folders inside them, each file once", async () => {
        stores.mediaFolders.set({ a: { name: "", icon: "", path: `/in${folderId}` }, b: { name: "", icon: "", path: `/in${folderId}/2026` } } as any)
        const inner = { isFolder: false, path: `/in${folderId}/2026/easter/Grace deep.png`, name: "Grace deep.png" }
        requestMain.mockImplementation(async (_id: string, { path }: { path: string[] }) => (path[0].startsWith("/in") ? { [`/in${folderId}/2026`]: { isFolder: true, path: `/in${folderId}/2026`, name: "Grace folder.png", files: [inner.path] }, [inner.path]: inner } : {}))

        await search("shows", "grace")
        expect(requestMain).toHaveBeenCalledWith("READ_FOLDER", { path: [`/in${folderId}`, `/in${folderId}/2026`], depth: SEARCH_DEPTH }, undefined, expect.any(Number))
        expect(found()).toEqual(["songs: Amazing grace", "media: Grace deep.png", "overlays: Grace banner"])
    })

    it("are shared with the search in the All list, and read once", async () => {
        await search("shows", "grace")
        const names = (await getSearchFolders("media")).map((file) => file.name)
        expect(names).toContain("Grace testimony.mp4")
        expect(requestMain).toHaveBeenCalledTimes(2)
    })

    it("keep what was found when they can not be read", async () => {
        await search("shows", "grace")
        requestMain.mockImplementation(async () => undefined)
        await vi.advanceTimersByTimeAsync(FOLDER_TIME)
        await search("shows", "grace t")
        expect(found()).toEqual(["media: Grace testimony.mp4"])
    })

    it("are read again after a while, for new files", async () => {
        await search("shows", "grace")
        await search("shows", "new grace")
        expect(requestMain).toHaveBeenCalledTimes(2)

        requestMain.mockImplementation(async () => files("New grace.png"))
        await vi.advanceTimersByTimeAsync(FOLDER_TIME)
        await search("shows", "new grac")
        expect(found()).toEqual(["media: New grace.png"])
    })
})

describe("favorites, sound effects and playlists", () => {
    const rows = (tab: string) =>
        get(alsoFound)
            .groups.find((group) => group.tab === tab)
            ?.items.map((item) => `${item.name} [${item.icon}, ${item.kind}]`)

    const addThem = () => {
        stores.media.set({
            "/x/grace sunset.jpg": { favourite: true },
            "https://x.test/grace.mp4?size=1": { favourite: true },
            "/x/grace notes.pdf.mp3": { favourite: true },
            "/x/grace song.mp3": { favourite: true, audio: true },
            "/x/grace not.jpg": {},
            "/f/grace.mp3": { favourite: true, audio: true },
            "/f/grace-background.jpg": { favourite: true }
        } as any)
        stores.effectsLibrary.set([
            { path: "/x/drum.mp3", name: "Grace drum" },
            { path: "/x/grace song.mp3", name: "Grace again" },
            { path: "/f/Amazing grace.mp3", name: "Grace twice" }
        ])
        stores.audioPlaylists.set({ p2: { name: "Grace worship", songs: ["a", "b"] }, p1: { name: "Grace one", songs: ["a"] }, p0: { name: "Grace empty", songs: [] } })
    }

    it("are after the files in the folders, each file once", async () => {
        addThem()
        await search("calendar", "grace")
        expect(rows("media")).toEqual(["Grace testimony.mp4 [video, items.video]", "grace-background.jpg [image, drawer.picture_favorite]", "grace sunset.jpg [image, drawer.picture_favorite]", "grace.mp4?size=1 [video, drawer.video_favorite]"])
        expect(rows("audio")).toEqual(["Amazing grace.mp3 [music, tabs.audio]", "grace song.mp3 [music, drawer.audio_favorite]", "grace.mp3 [music, drawer.audio_favorite]", "Grace drum [effect, drawer.sound_effect]", "Grace empty [playlist, drawer.playlist_songs]", "Grace one [playlist, drawer.playlist_song]", "Grace worship [playlist, drawer.playlist_songs]"])
        const items = get(alsoFound).groups.find((group) => group.tab === "audio")!.items
        expect(items.find((item) => item.name === "Grace worship")).toMatchObject({ id: "p2", type: "playlist", replace: ["2"] })
        expect(items.find((item) => item.name === "Grace drum")).toMatchObject({ id: "/x/drum.mp3", type: "audio" })
    })

    it("have a sound effect by its own name, when the file is not listed for it", async () => {
        stores.effectsLibrary.set([{ path: "/f/Amazing grace.mp3", name: "Applause" }])
        await search("calendar", "applause")
        expect(rows("audio")).toEqual(["Applause [effect, drawer.sound_effect]"])
    })

    it("keep a favorite in a folder in its place, before and after the folders are read", async () => {
        stores.media.set({ "/f/grace-background.jpg": { favourite: true } } as any)
        const names = ["Grace testimony.mp4 [video, items.video]", "grace-background.jpg [image, drawer.picture_favorite]"]
        await search("calendar", "grace")
        expect(rows("media")).toEqual(names)

        const answers: ((data: any) => void)[] = []
        requestMain.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
        await vi.advanceTimersByTimeAsync(FOLDER_TIME)
        await search("calendar", "grace")
        expect(rows("media")).toEqual(names)
    })

    it("are only what the open All list does not have, once the folders are read", async () => {
        addThem()
        stores.drawerTabsData.set({ audio: { enabled: true, activeSubTab: "all" } } as any)
        const answers: ((data: any) => void)[] = []
        requestMain.mockImplementation(() => new Promise((resolve) => answers.push(resolve)))
        await search("audio", "grace")
        expect(rows("audio")).toBeUndefined()

        answers.forEach((answer) => answer(files("Amazing grace.mp3", "grace.mp3")))
        await vi.advanceTimersByTimeAsync(0)
        expect(rows("audio")?.map((row) => row.split(" [")[0])).toEqual(["grace song.mp3", "Grace drum", "Grace empty", "Grace one", "Grace worship"])
    })

    it("are not there for another part of the open tab", async () => {
        addThem()
        stores.drawerTabsData.set({ audio: { enabled: true, activeSubTab: "favourites" } } as any)
        await search("audio", "grace")
        expect(rows("audio")).toBeUndefined()
    })
})

describe("online pictures", () => {
    const openOnline = (activeSubTab: string, online: string) => stores.drawerTabsData.set({ media: { enabled: true, activeSubTab, openedSubSubTab: { online } } } as any)

    it("are offered, unless they are open already", async () => {
        openOnline("online", "pixabay")
        await search("media", "grace")
        expect(get(alsoFound).online).toBe(false)
        await search("shows", "grace")
        expect(get(alsoFound).online).toBe(true)

        openOnline("online", "youtube")
        await search("media", "grace t")
        expect(get(alsoFound).online).toBe(true)
        openOnline("all", "unsplash")
        await search("media", "grace")
        expect(get(alsoFound).online).toBe(true)
    })

    it("are not asked by the search", async () => {
        await search("calendar", "grace")
        expect(requestMain.mock.calls.map(([id]) => id)).toEqual(["READ_FOLDER", "READ_FOLDER"])
    })
})

describe("lyrics online", () => {
    it("is offered in Songs, to those who can make songs", async () => {
        stores.special.set({ libraryTab: "song" })
        await search("shows", "grace")
        expect(get(alsoFound).lyrics).toBe(true)
        await search("media", "grace")
        expect(get(alsoFound).lyrics).toBe(false)
        access.shows = { global: "read" }
        await search("shows", "grace")
        expect(get(alsoFound).lyrics).toBe(false)
    })
})

describe("findByName", () => {
    it("finds the same names as the All list", () => {
        expect(matchesName("Amazing_Grace.mp3", "amazing grace")).toBe(true)
        expect(matchesName("other.mp3", "grace")).toBe(false)
    })

    it("ignores spaces and signs, and has names that start with it first", () => {
        const names = ["my grace.jpg", "Amazing_Grace.mp3", "amazing-grace 2.mp3", "other.mp3"].map((name) => ({ name }))
        expect(findByName(names, "amazing grace").map(({ name }) => name)).toEqual(["Amazing_Grace.mp3", "amazing-grace 2.mp3"])
        expect(findByName([{ name: "my grace" }, { name: "Grace" }], "grace").map(({ name }) => name)).toEqual(["Grace", "my grace"])
    })
})

describe("getRowsInView", () => {
    it("has only the rows in view", () => {
        expect(getRowsInView(3, 28, 500, 900)).toEqual({ start: 0, end: 3 })
        expect(getRowsInView(3000, 28, 500, 900)).toEqual({ start: 0, end: 43 })
        expect(getRowsInView(3000, 28, -28000, 900)).toEqual({ start: 990, end: 1043 })
        expect(getRowsInView(3000, 28, -90000, 900)).toEqual({ start: 3000, end: 3000 })
    })
})

describe("markQuery", () => {
    it("marks the word and escapes the rest", () => {
        expect(markQuery("Amazing grace", "grace")).toBe("Amazing <mark>grace</mark>")
        expect(markQuery("<b>my-grace", "grace")).toBe("&lt;b&gt;my-<mark>grace</mark>")
        expect(markQuery("<b>", "grace")).toBe("&lt;b&gt;")
    })
})

describe("the kept search", () => {
    it("is used once", () => {
        keepSearch("grace")
        expect([takeKeptSearch(), takeKeptSearch()]).toEqual(["grace", ""])
    })
})
