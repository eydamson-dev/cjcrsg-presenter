import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../bible/openBible", () => ({ openBiblePage: vi.fn() }))
vi.mock("../edit/scripts/edit", () => ({ openDrawer: vi.fn() }))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
vi.mock("./addFiles", () => ({ addFilesToService: vi.fn() }))

import * as stores from "../../stores"
import { contextMenuItems, contextMenuLayouts } from "../context/contextMenus"
import { openDrawer } from "../edit/scripts/edit"
import { addChoices, getAddChoices, runAddChoice } from "./addChoices"

const { activePopup, popupData } = stores as any

const ids = (isTemplate: boolean, bibleOn: boolean) => getAddChoices(isTemplate, bibleOn).map((a) => a.id)

beforeEach(() => {
    vi.clearAllMocks()
    activePopup.set(null)
    popupData.set({})
})

describe("add to service", () => {
    it("has five choices, in order", () => {
        expect(ids(false, true)).toEqual(["song", "presentation", "scripture", "import", "link"])
    })

    it("has a placeholder only in a template, and no Bible verse when the Bible is off", () => {
        expect(ids(true, true)).toEqual(["song", "presentation", "scripture", "import", "link", "placeholder"])
        expect(ids(false, false)).toEqual(["song", "presentation", "import", "link"])
    })

    it("opens the window with songs, and not the bottom", () => {
        runAddChoice("song")
        expect(get(activePopup)).toBe("pick_items")
        expect(get(popupData)).toEqual({ kind: "song" })
        expect(openDrawer).not.toHaveBeenCalled()
    })

    it("has the same choices on right-click, and no new section", () => {
        expect(contextMenuLayouts.project).toEqual(addChoices.map((a) => `service_${a.id}`))
        expect(contextMenuLayouts.project.map((id) => contextMenuItems[id].label)).toEqual(addChoices.map((a) => a.label))
        expect(contextMenuItems.section).toBeUndefined()
    })
})
