import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Show } from "../../../types/Show"

vi.mock("../../stores", () => ({ categories: writable({}), drawerTabsData: writable({}), special: writable({}) }))

import { categories, drawerTabsData, special } from "../../stores"
import { getOpenCategory, getOpenCategoryFor, getOpenCategoryForShow, getOpenKind, openCategory, openCategoryOfItem, switchKind } from "./openKind"

const open = () => [getOpenKind(get(special)), get(drawerTabsData).shows.activeSubTab]
const show = (data: object) => ({ settings: {}, slides: {}, category: null, ...data }) as unknown as Show

beforeEach(() => {
    categories.set({ song: { name: "", icon: "song" }, presentation: { name: "", icon: "presentation" }, hymns: { name: "Hymns", kind: "song" }, news: { name: "News", kind: "presentation" } })
    special.set({})
    drawerTabsData.set({ shows: { enabled: true, activeSubTab: "news" } })
})

describe("the open kind", () => {
    it("remembers the category of each kind", () => {
        expect(open()).toEqual(["presentation", "news"])
        switchKind("song")
        expect(open()).toEqual(["song", "all"])
        openCategory("hymns")
        switchKind("presentation")
        expect(open()).toEqual(["presentation", "news"])
        switchKind("song")
        expect(open()).toEqual(["song", "hymns"])
    })
    it("writes nothing when it is open already", () => {
        const changed = vi.fn()
        const stop = [special.subscribe(changed), drawerTabsData.subscribe(changed)]
        changed.mockClear()
        switchKind("presentation")
        openCategory("news")
        expect(changed).not.toHaveBeenCalled()
        stop.forEach((a) => a())
    })
    it("shows all when the open category is not for it", () => {
        expect(getOpenCategory({}, "hymns", get(categories))).toBe("all")
        expect(getOpenCategory({}, "presentation", get(categories))).toBe("all")
        expect(getOpenCategory({}, "deleted", get(categories))).toBe("all")
        expect(getOpenCategory({}, "unlabeled", get(categories))).toBe("unlabeled")
        switchKind("song")
        categories.update((a) => ({ ...a, news: { name: "News", kind: "song" } }))
        switchKind("presentation")
        expect(open()).toEqual(["presentation", "all"])
    })
})

describe("new items", () => {
    it("are only in the open category if it's for their kind", () => {
        expect(getOpenCategoryFor("presentation")).toBe("news")
        expect(getOpenCategoryFor("song")).toBe(null)
        expect(getOpenCategoryForShow(show({ slides: { a: { globalGroup: "verse" } } }))).toBe(null)
        expect(getOpenCategoryForShow(show({ category: "hymns" }))).toBe("news")
    })
    it("are visible in the library", () => {
        openCategoryOfItem(show({ category: "presentation" }))
        expect(open()).toEqual(["presentation", "all"])
        openCategoryOfItem(show({ category: "news" }))
        expect(open()).toEqual(["presentation", "all"])
        openCategoryOfItem(show({ category: "hymns" }))
        expect(open()).toEqual(["song", "hymns"])
    })
    it("don't open the other kind when they are made in another tab", () => {
        switchKind("song")
        openCategoryOfItem(show({ reference: { type: "scripture" } }))
        expect(open()).toEqual(["song", "all"])
    })
})
