import { describe, expect, it } from "vitest"
import type { Show } from "./Show"
import { getKindInfo } from "./ShowKind"

const show = (data: object) => ({ settings: { activeLayout: "", template: null }, slides: {}, category: null, ...data }) as unknown as Show

describe("what the list keeps about the kind", () => {
    it("always tells if there are song parts", () => {
        expect(getKindInfo(show({}))).toEqual({ hasSongParts: false })
        expect(getKindInfo(show({ slides: { a: { globalGroup: "intro" }, b: { globalGroup: "bridge" } } }))).toEqual({ hasSongParts: true })
    })

    it("keeps the choice of the user, then slides for the Bible and others", () => {
        expect(getKindInfo(show({ settings: { editor: "lyrics" }, reference: { type: "scripture" } })).editor).toBe("lyrics")
        expect(getKindInfo(show({ reference: { type: "calendar" } })).editor).toBe("slides")
    })

    it("works with a file that can't be read", () => {
        expect(getKindInfo({} as Show)).toEqual({ hasSongParts: false })
    })
})
