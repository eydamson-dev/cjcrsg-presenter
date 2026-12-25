import { describe, expect, it } from "vitest"
import { getVisibleTabs } from "./drawerTabs"

const tabs = ["shows", "media", "templates", "scripture", "calendar", "functions"].map((id) => ({ id }))
const ids = (activeTab: string, showAll = false) => getVisibleTabs(tabs, activeTab, showAll).map(({ id }) => id)

describe("getVisibleTabs", () => {
    it("hides the tabs that are used less", () => {
        expect(ids("shows")).toEqual(["shows", "media", "scripture"])
    })

    it("keeps the open tab in its place", () => {
        expect(ids("templates")).toEqual(["shows", "media", "templates", "scripture"])
    })

    it("shows all of them when asked", () => {
        expect(ids("shows", true)).toHaveLength(tabs.length)
    })
})
