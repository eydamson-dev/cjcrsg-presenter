import { describe, expect, it } from "vitest"
import type { ShowList } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { canPutInCategory, getCategoryKind, getCounts, getItemIcon, getItemKind, getItems, getKindIcon, getOwnCategories, getShownName, isKindKnown, mayBeWrongKind } from "./kinds"

const categories: Categories = {
    song: { name: "category.song", icon: "song", default: true },
    presentation: { name: "category.presentation", icon: "presentation", default: true },
    hymns: { name: "Hymns", icon: "star", kind: "song" },
    news: { name: "News", icon: "song", kind: "presentation" },
    old: { name: "Old", icon: "fire" },
    archive: { name: "Archive", icon: "fire", kind: "song", isArchive: true }
}
const item = (id: string, category: string | null, data: Partial<ShowList> = {}): ShowList => ({ id, name: id, category, timestamps: { created: 0, modified: null, used: null }, hasSongParts: false, ...data })

describe("a Bible verse", () => {
    const verse = (name: string, data: Partial<ShowList> = {}) => ({ ...item("a", "scripture", { editor: "slides", ...data }), name })

    it("is shown with a colon, also before it is loaded", () => {
        expect(getShownName(verse("Juan 3,16 - ASnD"))).toBe("Juan 3:16 - ASnD")
        expect(getShownName(verse("Juan 3,16", { category: null }), "scripture")).toBe("Juan 3:16")
        expect(getShownName(verse("Juan 3,7, 14, 16"))).toBe("Juan 3:7, 14, 16")
        expect(getShownName(verse("Juan 3,16-17 ; 4,1"))).toBe("Juan 3:16-17 ; 4:1")
        expect(getShownName(verse("Juan 3,16"), "scripture", ",")).toBe("Juan 3,16")
        expect(getItemIcon(verse("Juan 3,16"), categories)).toBe("scripture")
    })

    it("is the only item that changes", () => {
        expect(getShownName({ ...item("a", "hymns"), name: "10,000 Reasons" })).toBe("10,000 Reasons")
        expect(getShownName(verse("Hymn 3,16", { editor: "lyrics" }))).toBe("Hymn 3,16")
        expect(getShownName(undefined)).toBe("")
    })
})

describe("the kind of a category", () => {
    it("is its own kind before its icon", () => {
        expect(getCategoryKind("news", categories)).toBe("presentation")
        expect(getCategoryKind("hymns", categories)).toBe("song")
        expect(getCategoryKind("x", { x: { name: "", icon: "song" } })).toBe("song")
    })
    it("is not known without both", () => {
        expect(getCategoryKind("old", categories)).toBe(null)
        expect(getCategoryKind(null, categories)).toBe(null)
    })
    it("is the name for the two that are always there", () => {
        expect(getCategoryKind("presentation", { presentation: { name: "", icon: "song" } })).toBe("presentation")
    })
})

describe("the icon of an item", () => {
    it("is always the same for a presentation, whatever its category is", () => {
        expect(getItemIcon(item("a", "news"), categories)).toBe("presentation")
        expect(getItemIcon(item("a", "old"), categories)).toBe("presentation")
        expect(getItemIcon(item("a", null), categories)).toBe("presentation")
        expect(getItemIcon(item("a", "hymns", { editor: "slides" }), categories)).toBe("presentation")
    })
    it("is always the same for a song", () => {
        expect(getItemIcon(item("a", "hymns"), categories)).toBe("song")
        expect(getItemIcon(item("a", null, { hasSongParts: true }), categories)).toBe("song")
    })
    it("is its own for a Bible verse and a calendar event", () => {
        expect(getItemIcon(item("a", "news"), categories, "scripture")).toBe("scripture")
        expect(getItemIcon(item("a", null), categories, "calendar")).toBe("event")
    })
})

describe("the icon of a category", () => {
    it("is never the one of the other kind", () => {
        expect(getKindIcon("song", "presentation")).toBe("presentation")
        expect(getKindIcon("presentation", "song")).toBe("song")
        expect(getKindIcon("song", "song")).toBe("song")
    })
    it("is the one the user chose for the category", () => {
        expect(getKindIcon("star", "presentation")).toBe("star")
        expect(getKindIcon("song", null)).toBe("song")
        expect(getKindIcon(null, "song")).toBe("")
    })
})

describe("the kind of an item", () => {
    it("is chosen, then from the category, then from the content", () => {
        expect(getItemKind(item("a", "hymns", { editor: "slides" }), categories)).toBe("presentation")
        expect(getItemKind(item("a", "news", { hasSongParts: true }), categories)).toBe("presentation")
        expect(getItemKind(item("a", "old", { hasSongParts: true }), categories)).toBe("song")
        expect(getItemKind(item("a", null), categories)).toBe("presentation")
        expect(getItemKind(item("a", "deleted", { hasSongParts: true }), categories)).toBe("song")
    })
    it("is not known from an old list, if the category does not tell", () => {
        expect(isKindKnown(item("a", "old", { hasSongParts: undefined }), categories)).toBe(false)
        expect(isKindKnown(item("a", "hymns", { hasSongParts: undefined }), categories)).toBe(true)
    })
})

describe("an item that may be of the other kind", () => {
    const mayBeWrong = (category: string | null, data: Partial<ShowList> = {}) => mayBeWrongKind(item("a", category, data), categories)

    it("is one that is only guessed from the content", () => {
        expect(mayBeWrong(null)).toBe(true)
        expect(mayBeWrong("old", { hasSongParts: true })).toBe(true)
        expect(mayBeWrong("deleted")).toBe(true)
    })
    it("is not one that was chosen", () => {
        expect(mayBeWrong(null, { editor: "lyrics" })).toBe(false)
        expect(mayBeWrong(null, { editor: "slides" })).toBe(false)
        expect(mayBeWrong("hymns")).toBe(false)
        expect(mayBeWrong("news")).toBe(false)
    })
    it("is a presentation with verse or chorus parts, even if chosen", () => {
        expect(mayBeWrong(null, { editor: "slides", hasSongParts: true })).toBe(true)
        expect(mayBeWrong("news", { hasSongParts: true })).toBe(true)
        expect(mayBeWrong("hymns", { hasSongParts: true })).toBe(false)
    })
})

describe("lists for the library", () => {
    const items = [item("a", "hymns"), item("b", "old", { hasSongParts: true }), item("c", "news"), item("d", null, { hasSongParts: true }), item("e", "archive"), item("f", "song")]

    it("has each item in one of the two", () => {
        expect(getItems("song", items, categories).map(({ id }) => id)).toEqual(["a", "b", "d", "e", "f"])
        expect(getItems("presentation", items, categories).map(({ id }) => id)).toEqual(["c"])
    })
    it("lists the own categories, one without a kind by its items", () => {
        expect(getOwnCategories("song", categories, items).map(({ id }) => id)).toEqual(["hymns", "old", "archive"])
        expect(getOwnCategories("presentation", categories, items).map(({ id }) => id)).toEqual(["news"])
        expect(getOwnCategories("presentation", categories, []).map(({ id }) => id)).toEqual(["news", "old"])
    })
    it("counts them", () => {
        expect(getCounts(getItems("song", items, categories), categories)).toEqual({ all: 4, unlabeled: 1, categories: { hymns: 1, old: 1, archive: 1, song: 1 } })
    })
})

it("only puts an item in a category for its kind", () => {
    expect(canPutInCategory(item("a", "hymns"), "archive", categories)).toBe(true)
    expect(canPutInCategory(item("a", "hymns"), "news", categories)).toBe(false)
    expect(canPutInCategory(item("a", "hymns"), "presentation", categories)).toBe(false)
    expect(canPutInCategory(item("a", "news"), "hymns", categories)).toBe(false)
    expect(canPutInCategory(item("a", "news"), "deleted", categories)).toBe(false)
    expect(canPutInCategory(item("a", "news"), null, categories)).toBe(true)
})
