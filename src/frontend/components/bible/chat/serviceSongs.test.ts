import { describe, expect, it } from "vitest"
import { getSongTitles } from "./serviceSongs"

const song = (name: string) => ({ name, category: "songs", settings: {}, hasSongParts: true }) as any
const shows = {
    a: song("Amazing Grace"),
    b: song("Blessed Assurance"),
    copy: song("amazing grace "),
    empty: song("  "),
    talk: { name: "Welcome", category: "news", settings: {}, hasSongParts: false } as any
}
const categories = { songs: { name: "Songs", editor: "lyrics" }, news: { name: "News" } } as any
const titles = (items: any[]) => getSongTitles(items, shows, categories)

describe("the songs of a service", () => {
    it("has each title once, in the order of the service", () => {
        expect(titles([{ id: "b" }, { id: "a", type: "show" }, { id: "b" }, { id: "copy" }])).toEqual(["Blessed Assurance", "Amazing Grace"])
    })

    it("leaves out presentations, other items and songs that are gone", () => {
        expect(titles([{ id: "talk" }, { id: "a", type: "video" }, { id: "gone" }, { id: "empty" }])).toEqual([])
        expect(titles([])).toEqual([])
    })
})
