import { describe, expect, it, vi } from "vitest"
import { template } from "../../../electron/utils/menuTemplate"
import { contextMenuItems, contextMenuLayouts } from "./contextMenus"

const sendToMain = vi.hoisted(() => vi.fn())
vi.mock("../service/addChoices", () => ({ rightClickChoices: [] }))
vi.mock("electron", () => ({ app: { name: "test" } }))
vi.mock("../../../electron", () => ({ isMac: false, isProd: true }))
vi.mock("../../../electron/IPC/main", () => ({ sendToMain }))
vi.mock("../../../electron/IPC/responsesMain", () => ({ openURL: vi.fn() }))

describe("Check for updates in the Help menu", () => {
    it("is there on Windows, before About", () => {
        const help = contextMenuLayouts.help
        expect(help.slice(help.indexOf("quick_start_guide"))).toEqual(["quick_start_guide", "check_updates", "about"])
        expect(contextMenuItems.check_updates).toEqual({ label: "about.check_updates", icon: "loop" })
    })

    it("is there on Linux, before About", () => {
        const help = template({}).at(-1).submenu
        expect(help.map((a: any) => a.label).slice(-3)).toEqual(["Quick start guide", "Check for updates", "About"])

        help.at(-2).click()
        expect(sendToMain).toHaveBeenCalledWith("MENU", "check_updates")
    })
})
