import { describe, expect, it, vi } from "vitest"

vi.mock("./media", () => ({
    getExtension: (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase(),
    getFileName: (path: string) => path.slice(path.lastIndexOf("/") + 1),
    isMediaExtension: (extension: string) => ["png", "mp4"].includes(extension),
    removeExtension: (name: string) => (name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name)
}))

import { getBackgroundName } from "./backgroundName"

describe("getBackgroundName", () => {
    it("leaves out the file ending", () => {
        expect(getBackgroundName({ path: "/a/Sunset.png" }, {})).toBe("Sunset")
        expect(getBackgroundName({ path: "/a/x.mp4", name: "Moving colors.mp4" }, {})).toBe("Moving colors")
        expect(getBackgroundName({ name: "St. Mark hall" }, {})).toBe("St. Mark hall")
    })
    it("names an online player, or nothing", () => {
        expect(getBackgroundName({ path: "abc123", type: "player", data: { name: "Our church website" } }, {})).toBe("Our church website")
        expect(getBackgroundName({ id: "abc123", type: "player" }, { abc123: { name: "Our video" } })).toBe("Our video")
        expect(getBackgroundName({ path: "abc123", type: "player" }, {})).toBe("")
    })
})
