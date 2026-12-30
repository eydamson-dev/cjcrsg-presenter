import { describe, expect, it } from "vitest"
import { isPlayKeyHeld } from "./shortcutsHelper"

// slide and group keys, number keys, custom action keys and first letters are all single characters
const PLAY_KEYS = ["PageDown", "PageUp", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", " ", "1", "c", "V", "F6"]

describe("isPlayKeyHeld", () => {
    it("holds the keys that play something while the lyrics window is open, and not without it", () => {
        PLAY_KEYS.forEach((key) => {
            expect(isPlayKeyHeld({ key }, "search_lyrics"), key).toBe(true)
            expect(isPlayKeyHeld({ key }, null), key).toBe(false)
        })
    })

    it("never holds the keys that clear the screen, or Ctrl keys", () => {
        ;["Escape", "F1", "F2", "F3", "F4", "F5", "."].forEach((key) => expect(isPlayKeyHeld({ key }, "search_lyrics"), key).toBe(false))
        expect(isPlayKeyHeld({ key: "l", ctrlKey: true }, "search_lyrics")).toBe(false)
        expect(isPlayKeyHeld({ key: "r", metaKey: true }, "search_lyrics")).toBe(false)
    })

    it("holds nothing with another window open", () => {
        PLAY_KEYS.forEach((key) => expect(isPlayKeyHeld({ key }, "next_timer"), key).toBe(false))
    })
})
