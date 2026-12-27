import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getKindInfo } from "../../../types/ShowKind"

const mocks = vi.hoisted(() => ({ history: vi.fn(), loadShows: vi.fn(), access: {} as { [key: string]: string } }))
vi.mock("../../stores", () => ({ categories: writable({}), drawerTabsData: writable({}), outputs: writable({}), shows: writable({}), showsCache: writable({}), special: writable({}) }))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/setShow", () => ({ loadShows: mocks.loadShows }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => structuredClone(a) }))
vi.mock("../../utils/common", () => ({ wait: () => Promise.resolve() }))
vi.mock("../../utils/profile", () => ({ getAccess: () => mocks.access }))

import * as stores from "../../stores"
import { canMoveToKind, createOwnCategory, moveToKind, putInCategory } from "./moveItems"

const { categories, drawerTabsData, outputs, shows, showsCache, special } = stores as any

const show = (category: string | null, part = "", data = {}) => ({ name: "", category, settings: { activeLayout: "x" }, slides: part ? { a: { globalGroup: part } } : {}, timestamps: { created: 5, modified: 10, used: null }, ...data })
const files: { [key: string]: any } = {
    hymn: show("hymns", "verse"),
    plain: show("hymns"),
    news: show("news"),
    loose: show(null),
    locked: show("hymns", "verse", { locked: true })
}
const changes = () => mocks.history.mock.calls.flatMap(([data]) => data.newData.data)

beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(mocks.access).forEach((key) => delete mocks.access[key])
    categories.set({
        song: { name: "", icon: "song" },
        presentation: { name: "", icon: "presentation" },
        hymns: { name: "Hymns", kind: "song" },
        youth: { name: "Youth", kind: "song", metadata: { display: "first" } },
        news: { name: "News", kind: "presentation" }
    })
    drawerTabsData.set({ shows: { enabled: true, activeSubTab: "all" } })
    special.set({})
    outputs.set({})
    showsCache.set({})
    shows.set(Object.fromEntries(Object.entries(files).map(([id, a]) => [id, { name: a.name, category: a.category, timestamps: a.timestamps, ...(a.locked ? { locked: true } : {}), ...getKindInfo(a) }])))
    mocks.loadShows.mockImplementation(async (ids: string[]) => showsCache.update((a: any) => ({ ...a, ...Object.fromEntries(ids.map((id) => [id, structuredClone(files[id])])) })))
})

describe("put in a category", () => {
    it("refuses the other kind", async () => {
        expect(await putInCategory(["hymn", "news"], "youth")).toEqual({ moved: ["hymn"], skipped: ["news"] })
        expect(changes()).toEqual([{ id: "hymn", show: { category: "youth" } }])
        expect(await putInCategory(["hymn"], "news")).toEqual({ moved: [], skipped: ["hymn"] })
        expect(await putInCategory(["hymn"], "deleted")).toEqual({ moved: [], skipped: ["hymn"] })
        expect(mocks.history).toHaveBeenCalledTimes(1)
    })
    it("keeps a song a song without its category", async () => {
        await putInCategory(["plain", "hymn"], null)
        expect(changes()).toEqual([
            { id: "plain", show: { category: null, settings: { activeLayout: "x", editor: "lyrics" } } },
            { id: "hymn", show: { category: null } }
        ])
    })
    it("keeps the lock, and respects read-only", async () => {
        await putInCategory(["locked"], "youth")
        expect(changes()).toEqual([{ id: "locked", show: { locked: true, category: "youth" } }])
        mocks.access.youth = "read"
        expect((await putInCategory(["hymn"], "youth")).moved).toEqual([])
    })
    it("never changes what is on the screen", async () => {
        outputs.set({ a: { out: { slide: { id: "hymn" } } } })
        expect((await putInCategory(["hymn"], "youth")).moved).toEqual([])
        expect((await putInCategory(["hymn"], "song")).moved).toEqual(["hymn"])
    })
})

describe("move to the other kind", () => {
    it("changes several at once, in one step", async () => {
        expect(await moveToKind(["hymn", "plain", "news", "locked", "deleted"], "presentation")).toEqual({ moved: ["hymn", "plain"], skipped: ["news", "locked", "deleted"] })
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(mocks.history.mock.calls[0][0].save).toBe(undefined)
        const [hymn, plain] = changes()
        // the verses alone would make it a song
        expect(hymn.show).toMatchObject({ category: "presentation", timestamps: { created: 5 } })
        expect(hymn.show.timestamps.modified).toBeGreaterThan(10)
        expect(plain.show.category).toBe("presentation")
    })
    it("gives the kind to an item when there is no category for it", async () => {
        categories.update(({ song: _song, ...a }: any) => a)
        await moveToKind(["loose"], "song")
        expect(changes()[0].show).toMatchObject({ category: null, settings: { editor: "lyrics" } })
    })
    it("tells if it can be used", () => {
        expect(canMoveToKind("hymn", "presentation")).toBe(true)
        expect(canMoveToKind("hymn", "song")).toBe(false)
        expect(canMoveToKind("locked", "presentation")).toBe(false)
        mocks.access.global = "read"
        expect(canMoveToKind("hymn", "presentation")).toBe(false)
    })
})

it("creates a category for the kind that is asked for", () => {
    createOwnCategory("song")
    expect(get(special as any).libraryTab).toBe("song")
    expect(mocks.history).toHaveBeenCalledWith({ id: "UPDATE", location: { page: "drawer", id: "category_shows" } })
})
