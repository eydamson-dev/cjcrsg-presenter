import { describe, expect, it } from "vitest"
import { draggedHeight, MIN_EDITOR, MIN_PANEL } from "./panelHeight"

const start = { y: 500, panel: 200, editor: 400 }

describe("the height of the slides panel", () => {
    it("follows the line", () => {
        expect(draggedHeight(start, 450)).toBe(250)
        expect(draggedHeight(start, 530)).toBe(170)
    })

    it("keeps room for itself and for the big slide", () => {
        expect(draggedHeight(start, 2000)).toBe(MIN_PANEL)
        expect(draggedHeight(start, -2000)).toBe(600 - MIN_EDITOR)
    })

    it("is never below its own minimum, also with little room", () => {
        expect(draggedHeight({ y: 500, panel: 90, editor: 100 }, 400)).toBe(MIN_PANEL)
    })
})
