import { readFileSync } from "fs"
import { describe, expect, it } from "vitest"

describe("the slides strip", () => {
    // without this the border of the picked slide is stretched down to the bottom of the strip
    it("keeps each row as high as its slides", () => {
        const source = readFileSync(new URL("./SlidePicker.svelte", import.meta.url), "utf8")
        const grid = source.match(/\n    \.slides \{[^}]*\}/)?.[0]
        expect(grid).toContain("align-content: start;")
    })
})
