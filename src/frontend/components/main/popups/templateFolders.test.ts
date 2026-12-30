import { describe, expect, it, vi } from "vitest"

const WORDS: { [key: string]: string } = { "category.song": "Songs", "category.presentation": "Presentations", "category.scripture": "Scripture" }
vi.mock("../../../utils/language", () => ({ translateText: (text: string) => WORDS[text] || text }))
vi.mock("../../../utils/search", () => ({ formatSearch: (text: string) => text.toLowerCase() }))

import { getFirstFolder, getFolderTemplates, getListedTemplates, getTemplateFolders, searchTemplates, trimScriptureTemplates } from "./templateFolders"

const categories: any = {
    song: { name: "category.song", icon: "song", default: true },
    scripture: { name: "category.scripture", icon: "scripture", default: true },
    presentation: { name: "category.presentation", icon: "presentation", default: true },
    empty: { name: "Easter", icon: "star" },
    old: { name: "Old", icon: "fire", isArchive: true }
}
const template = (name: string, category: string | null, settings: any = {}) => ({ name, category, color: null, items: [], settings })
const templates: any = {
    big10: template("Big 10", "song"),
    big2: template("Big 2", "song"),
    header: template("Header", "presentation"),
    scripture: template("Scripture", "scripture"),
    scripture_2: template("Scripture 2", "scripture"),
    scriptureLT: template("Scripture LT", "scripture"),
    mine: template("My verses", "scripture"),
    loose: template("Loose", null),
    lost: template("Lost", "deleted"),
    older: template("Big old", "old"),
    words: template("Words", "song", { mode: "text" })
}
const list = getListedTemplates(templates)
const ids = (a: { id: string }[]) => a.map(({ id }) => id)
const counts = (a: { id: string; count: number }[]) => Object.fromEntries(a.map(({ id, count }) => [id, count]))

describe("the templates that are listed", () => {
    it("are by name, without the ones for text only", () => {
        expect(ids(list)).toEqual(["big2", "big10", "older", "header", "loose", "lost", "mine", "scripture", "scripture_2", "scriptureLT"])
    })
    it("are not hidden, or in a folder that the profile may not see", () => {
        expect(ids(getListedTemplates(templates, { scripture: "none", song: "read" }, ["big2"]))).toEqual(["big10", "older", "header", "loose", "lost"])
    })
    it("are for the right number of Bibles", () => {
        expect(ids(getFolderTemplates(trimScriptureTemplates(list, ""), "scripture", categories))).toEqual(["mine", "scripture", "scriptureLT"])
        expect(ids(getFolderTemplates(trimScriptureTemplates(list, "_2"), "scripture", categories))).toEqual(["mine", "scripture_2"])
        expect(trimScriptureTemplates(list, "")).toHaveLength(list.length - 1)
    })
})

describe("the folders", () => {
    const folders = getTemplateFolders(list, categories)

    it("are by their translated name, with the archived ones apart", () => {
        expect(ids(folders.own)).toEqual(["empty", "presentation", "scripture", "song"])
        expect(ids(folders.archived)).toEqual(["old"])
    })
    it("have the number of templates in them, and an empty one stays", () => {
        expect(counts([...folders.own, ...folders.archived])).toEqual({ empty: 0, presentation: 1, scripture: 4, song: 2, old: 1 })
    })
    it("have no archived templates in All, and those of a removed folder in Unlabeled", () => {
        expect(folders.all.count).toBe(9)
        expect(folders.unlabeled.count).toBe(2)
        expect(ids(getFolderTemplates(list, "unlabeled", categories))).toEqual(["loose", "lost"])
    })
    it("are not listed when the profile may not see them", () => {
        const access = { song: "none", old: "none" }
        const seen = getTemplateFolders(getListedTemplates(templates, access), categories, access)
        expect(ids(seen.own)).toEqual(["empty", "presentation", "scripture"])
        expect(seen.archived).toEqual([])
        expect(seen.all.count).toBe(7)
    })
})

describe("the folder it opens at", () => {
    const first = (opened: any, categoryList = categories, templateList = list) => getFirstFolder(opened, templateList, categoryList)

    it("fits the open item", () => {
        expect(first({ kind: "song", active: "header" })).toBe("song")
        expect(first({ kind: "presentation" })).toBe("presentation")
        expect(first({ id: "scripture", active: "big2" })).toBe("scripture")
        expect(first({ id: "scripture_drawer" })).toBe("scripture")
    })
    it("is the one of the template in use in other places", () => {
        expect(first({ active: "header" })).toBe("presentation")
        expect(first({ active: "older" })).toBe("old")
        expect(first({ active: "lost" })).toBe("unlabeled")
        expect(first({ active: "removed" })).toBe("all")
        expect(first({})).toBe("all")
    })
    it("is All when the folder is removed or has nothing to show", () => {
        const { song: _removed, ...others } = categories
        expect(first({ kind: "song" }, others)).toBe("all")
        expect(first({ kind: "song" }, categories, getListedTemplates(templates, {}, ["big2", "big10"]))).toBe("all")
    })
})

describe("the search", () => {
    it("looks in all folders", () => {
        expect(ids(searchTemplates(list, "BIG"))).toEqual(["big2", "big10", "older"])
        expect(ids(searchTemplates(list, "scripture l"))).toEqual(["scriptureLT"])
        expect(searchTemplates(list, "nothing")).toEqual([])
    })
    it("lists everything without a word", () => {
        expect(searchTemplates(list, " ")).toEqual(list)
    })
})
