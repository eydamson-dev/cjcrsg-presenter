import { get } from "svelte/store"
import { beforeEach, describe, expect, it } from "vitest"
import { special } from "../../stores"
import { getOpenTool, keepOpened, setToolsHidden, toolsHidden } from "./foldedTools"

// the same steps as the editor takes
function editor() {
    let mediaOpen = false
    let opened = false
    let active = "text"
    return {
        media(open: boolean) {
            mediaOpen = open
            opened = keepOpened(mediaOpen, opened, active)
        },
        press(id: string) {
            setToolsHidden(false)
            opened = keepOpened(mediaOpen, opened, active, id)
            active = id
        },
        // the button "Hide tools" or "Show tools"
        fold(hide: boolean) {
            setToolsHidden(hide)
            opened = keepOpened(mediaOpen, !hide, active)
        },
        shown: () => getOpenTool(get(toolsHidden), mediaOpen, opened, active)
    }
}

describe("folded tools", () => {
    beforeEach(() => special.set({}))

    it("shows the tools while the Media tab is closed", () => {
        const tools = editor()
        expect(tools.shown()).toBe("text")
        tools.press("slide")
        tools.press("slide")
        expect(tools.shown()).toBe("slide")
    })

    it("folds them while the Media tab is open, until a tab is pressed", () => {
        const tools = editor()
        tools.media(true)
        expect(tools.shown()).toBe("")
        tools.press("text")
        expect(tools.shown()).toBe("text")
        tools.press("item")
        expect(tools.shown()).toBe("item")
        tools.press("item")
        expect(tools.shown()).toBe("")
    })

    it("shows the last tab after closing, and folds again when opened again", () => {
        const tools = editor()
        tools.media(true)
        tools.press("filters")
        tools.media(false)
        expect(tools.shown()).toBe("filters")
        tools.media(true)
        expect(tools.shown()).toBe("")
    })

    it("is open when nothing is saved", () => {
        expect(get(toolsHidden)).toBe(false)
        expect(editor().shown()).toBe("text")
    })

    it("keeps the choice with the other small choices", () => {
        special.set({ presentLayout: "columns" })
        setToolsHidden(true)
        expect(get(special)).toEqual({ presentLayout: "columns", toolsHidden: true })
        expect(get(toolsHidden)).toBe(true)
        setToolsHidden(false)
        expect(get(special)).toEqual({ presentLayout: "columns", toolsHidden: false })
    })

    it("folds them when hidden, with and without the Media tab", () => {
        const tools = editor()
        tools.fold(true)
        expect(tools.shown()).toBe("")
        tools.media(true)
        expect(tools.shown()).toBe("")
        tools.media(false)
        expect(tools.shown()).toBe("")
    })

    it("opens them again with a press on a tab, also the selected one", () => {
        const tools = editor()
        tools.fold(true)
        tools.press("text")
        expect(tools.shown()).toBe("text")
        expect(get(toolsHidden)).toBe(false)

        tools.media(true)
        tools.press("slide")
        tools.fold(true)
        tools.press("slide")
        expect(tools.shown()).toBe("slide")
    })

    it("opens them only here with the Media tab open, and everywhere after it closes", () => {
        const tools = editor()
        tools.media(true)
        tools.fold(false)
        expect(tools.shown()).toBe("text")
        tools.media(false)
        expect(tools.shown()).toBe("text")
        tools.media(true)
        expect(tools.shown()).toBe("")
        tools.media(false)
        expect(tools.shown()).toBe("text")
    })
})
