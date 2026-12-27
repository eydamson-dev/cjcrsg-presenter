import { get } from "svelte/store"
import { describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activeDrawerTab: writable("media"), categories: writable({}), drawerTabsData: writable({}), special: writable({}) }
})

import { activeDrawerTab, special } from "../../stores"
import { getOpenButtonId, getTabButtons, openTabButton } from "./tabButtons"

describe("tab buttons", () => {
    it("has Songs and Presentations where the library was, first", () => {
        expect(getTabButtons().map(({ id }) => id)).toEqual(["songs", "presentations", "media", "audio", "overlays", "templates", "scripture", "calendar", "functions"])
    })

    it("marks the button of the open kind", () => {
        expect(getOpenButtonId("shows", "song")).toBe("songs")
        expect(getOpenButtonId("shows", "presentation")).toBe("presentations")
        expect(getOpenButtonId("media", "song")).toBe("media")
    })

    it("opens the kind of the button from another tab", () => {
        openTabButton(getTabButtons()[0])
        expect(get(activeDrawerTab)).toBe("shows")
        expect(get(special).libraryTab).toBe("song")
        // the choice is kept while another tab is open
        openTabButton(getTabButtons()[2])
        expect(get(activeDrawerTab)).toBe("media")
        expect(get(special).libraryTab).toBe("song")
    })
})
