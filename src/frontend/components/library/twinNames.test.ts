import { describe, expect, it, vi } from "vitest"

vi.mock("../../utils/language", () => ({ translateText: (text: string) => ({ "tabs.songs": "Songs", "tabs.presentations": "Presentations" })[text] || text }))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activeDrawerTab: writable("shows"), categories: writable({}), drawerTabsData: writable({}), special: writable({}) }
})

import { labelTwins } from "./twinNames"

describe("labelTwins", () => {
    it("adds the kind to categories with the same name only", () => {
        const categories: any = { a: { name: "Youth", kind: "song" }, b: { name: "Youth", kind: "presentation" }, c: { name: "Christmas", kind: "song" } }
        const list = Object.entries(categories).map(([id, { name }]: any) => ({ id, name }))
        expect(labelTwins(list, categories).map(({ name }) => name)).toEqual(["Youth (Songs)", "Youth (Presentations)", "Christmas"])
    })
})
