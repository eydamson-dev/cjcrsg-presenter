import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../stores", async (original) => Object.fromEntries(Object.keys(await original<object>()).map((id) => [id, writable(null)])))
vi.mock("../actions/actions", () => ({ runActionId: vi.fn() }))
vi.mock("../bible/openBible", () => ({ openBiblePage: vi.fn() }))
vi.mock("../edit/scripts/edit", () => ({ openDrawer: vi.fn() }))
vi.mock("../helpers/history", () => ({ history: vi.fn() }))
vi.mock("../main/popups/createShow/newItem", () => ({ createFromButton: vi.fn() }))
vi.mock("./addFiles", () => ({ addFilesToService: vi.fn() }))

import * as stores from "../../stores"
import { contextMenuItems, contextMenuLayouts } from "../context/contextMenus"
import { openDrawer } from "../edit/scripts/edit"
import { createFromButton } from "../main/popups/createShow/newItem"
import { addChoices, getAddChoices, isChoiceShown, rightClickChoices, runAddChoice } from "./addChoices"

const { activePopup, activeProfile, popupData, profiles } = stores as any

const ids = (isTemplate: boolean, bibleOn: boolean) => getAddChoices(isTemplate, bibleOn).map((a) => a.id)

beforeEach(() => {
    vi.clearAllMocks()
    activePopup.set(null)
    popupData.set({})
    activeProfile.set(null)
})

describe("add to service", () => {
    it("has five choices, in order", () => {
        expect(ids(false, true)).toEqual(["song", "presentation", "scripture", "import", "link"])
    })

    it("has a placeholder only in a template, and no Bible verse when the Bible is off", () => {
        expect(ids(true, true)).toEqual(["song", "presentation", "scripture", "import", "link", "placeholder"])
        expect(ids(false, false)).toEqual(["song", "presentation", "import", "link"])
    })

    it("offers no new song or presentation to a profile that can not change them", () => {
        const shown = () => rightClickChoices.filter(({ id }) => isChoiceShown(id, false, true)).map((a) => a.id)
        profiles.set({ helper: { access: { shows: { global: "read" } } } })
        expect(shown()).toContain("new_song")

        activeProfile.set("helper")
        expect(shown()).toEqual(["scripture", "import", "link"])
        profiles.set({ helper: { access: { shows: { global: "none" } } } })
        expect(shown()).toEqual(["scripture", "import", "link"])
        profiles.set({ helper: { access: {} } })
        expect(shown()).toContain("new_presentation")
    })

    it("opens the window with songs, and not the bottom", () => {
        runAddChoice("song")
        expect(get(activePopup)).toBe("pick_items")
        expect(get(popupData)).toEqual({ kind: "song" })
        expect(openDrawer).not.toHaveBeenCalled()
    })

    it("makes them right away from the right-click", () => {
        runAddChoice("new_song")
        runAddChoice("new_presentation")
        expect(vi.mocked(createFromButton).mock.calls).toEqual([["song"], ["presentation"]])
    })

    it("makes a new song or presentation on right-click, and no new section", () => {
        expect(contextMenuLayouts.project).toEqual(["new_song", "new_presentation", "scripture", "import", "link", "placeholder"].map((id) => `service_${id}`))
        expect(contextMenuLayouts.project.map((id) => contextMenuItems[id].label)).toEqual(["new.song", "new.presentation", "start.bible_verse", "popup.import", "start.link", "new.placeholder"])
        // the rest are the choices of the button, not copies
        rightClickChoices.slice(2).forEach((choice) => expect(addChoices).toContain(choice))
        expect(contextMenuItems.section).toBeUndefined()
    })
})
