import { describe, expect, it } from "vitest"
import { getContrast } from "../../helpers/color"
import { DARK_THEME, LIGHT_THEME, defaultThemes } from "./defaultThemes"

// white text contrasts with a dark background, black text with a light one
const textFor = (themeId: string) => getContrast(defaultThemes[themeId]?.colors?.primary || "")

describe("light/dark switch themes", () => {
    it("uses a dark theme for dark mode", () => expect(textFor(DARK_THEME)).toBe("#FFFFFF"))
    it("uses a light theme for light mode", () => expect(textFor(LIGHT_THEME)).toBe("#000000"))
})
