import { describe, expect, it } from "vitest"
import { getShortNames } from "./partNames"

describe("getShortNames", () => {
    it("uses the first letter and the number", () => {
        expect(getShortNames(["Verse 1", "Chorus", "Verse 2", "Chorus 2"])).toEqual({ "Verse 1": "V1", Chorus: "C", "Verse 2": "V2", "Chorus 2": "C2" })
    })
    it("uses the first letter of each word", () => {
        expect(getShortNames(["Pre-Chorus 2", "Pre Chorus"])).toEqual({ "Pre-Chorus 2": "PC2", "Pre Chorus": "PC" })
    })
    it("keeps different names apart", () => {
        expect(getShortNames(["Bridge", "Break", "Bridge 2", "Break 2"])).toEqual({ Bridge: "B", Break: "Br", "Bridge 2": "B2", "Break 2": "Br2" })
    })
    it("works without a letter or a name", () => {
        expect(getShortNames(["", "3", "主歌 1"])).toEqual({ "3": "3", "主歌 1": "主1" })
    })
})
