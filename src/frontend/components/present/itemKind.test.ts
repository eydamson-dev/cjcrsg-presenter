import { describe, expect, it } from "vitest"
import type { Show } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { getEditorKind } from "./itemKind"

const categories = { song: { name: "Songs", icon: "song" }, info: { name: "Info", icon: "presentation" }, worship: { name: "Worship", icon: "song" }, other: { name: "Other", icon: "star" } } as unknown as Categories
const show = (data: object) => ({ settings: { activeLayout: "", template: null }, slides: {}, category: null, ...data }) as unknown as Show

describe("which editor an item opens in", () => {
    it("follows the category", () => {
        expect(getEditorKind(show({ category: "song" }), categories)).toBe("song")
        expect(getEditorKind(show({ category: "worship" }), categories)).toBe("song")
        expect(getEditorKind(show({ category: "info", slides: { a: { globalGroup: "verse" } } }), categories)).toBe("slides")
    })

    it("looks for song parts when the category does not tell", () => {
        expect(getEditorKind(show({ category: "other", slides: { a: { globalGroup: "chorus" } } }), categories)).toBe("song")
        expect(getEditorKind(show({ slides: { a: { globalGroup: "intro" } } }), categories)).toBe("slides")
        expect(getEditorKind(show({}), categories)).toBe("slides")
    })

    it("opens scripture and calendar slides one by one", () => {
        expect(getEditorKind(show({ category: "song", reference: { type: "scripture" } }), categories)).toBe("slides")
    })

    it("follows the choice of the user first", () => {
        expect(getEditorKind(show({ category: "song", settings: { editor: "slides" } }), categories)).toBe("slides")
        expect(getEditorKind(show({ category: "info", settings: { editor: "lyrics" } }), categories)).toBe("song")
    })
})
