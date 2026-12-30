import { beforeEach, describe, expect, it, vi } from "vitest"
import { closeContextMenu } from "../../utils/shortcuts"
import { handleKeydown } from "./contextMenuSearch"

vi.mock("../../utils/shortcuts", () => ({ closeContextMenu: vi.fn() }))
vi.mock("../../utils/search", () => ({ formatSearch: (value: string) => value }))
vi.mock("./contextMenus", () => ({ contextMenuItems: {} }))
vi.mock("./loadItems", () => ({ loadItems: () => [] }))

const escape = () => ({ key: "Escape", preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() })
const press = (e: ReturnType<typeof escape>, menuOpen: boolean) => handleKeydown(e as any, menuOpen, "", null, 0, null, () => {})

describe("Escape and the right-click menu", () => {
    beforeEach(() => vi.clearAllMocks())

    it("is used up by the open menu, so nothing else clears the screen", () => {
        const e = escape()
        press(e, true)

        expect(e.preventDefault).toHaveBeenCalled()
        expect(e.stopImmediatePropagation).toHaveBeenCalled()
        expect(closeContextMenu).toHaveBeenCalled()
    })

    it("is left alone when no menu is open", () => {
        const e = escape()

        expect(press(e, false)).toBeNull()
        expect(e.preventDefault).not.toHaveBeenCalled()
        expect(e.stopImmediatePropagation).not.toHaveBeenCalled()
        expect(closeContextMenu).not.toHaveBeenCalled()
    })
})
