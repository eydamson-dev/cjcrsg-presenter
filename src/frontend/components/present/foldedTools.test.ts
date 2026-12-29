import { describe, expect, it } from "vitest"
import { getOpenTool, keepOpened } from "./foldedTools"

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
            opened = keepOpened(mediaOpen, opened, active, id)
            active = id
        },
        shown: () => getOpenTool(mediaOpen, opened, active)
    }
}

describe("folded tools", () => {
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
})
