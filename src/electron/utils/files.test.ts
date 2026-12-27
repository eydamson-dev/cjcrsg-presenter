import fs from "fs"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const folder = vi.hoisted(() => ({ path: "" }))
const store = vi.hoisted(() => ({}) as { [key: string]: any })
vi.mock("electron", () => ({ app: { getPath: () => folder.path }, dialog: {}, shell: {} }))
vi.mock("exif", () => ({ ExifImage: vi.fn() }))
vi.mock("../data/store", () => ({ _store: {}, appDataPath: "", config: { get: () => folder.path }, getStore: (id: string) => store[id], setStore: (_store: any, _data: any) => {}, setStoreValue: vi.fn() }))
vi.mock("../data/thumbnails", () => ({ createThumbnail: vi.fn(), doesMediaExist: vi.fn(), filePathHashCode: vi.fn() }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("./../index", () => ({ mainWindow: null, setAutoProfile: vi.fn() }))

import { getDataFolderPath, loadShows, loadShowsAsync } from "./files"

const show = (name: string, part: string) => ({ name, category: "own", settings: {}, timestamps: { created: 1, modified: 2, used: null }, slides: { a: { globalGroup: part, items: [] } } })
const cached = (name: string, data = {}) => ({ name, category: "own", timestamps: { created: 1, modified: 2, used: null }, quickAccess: {}, ...data })
const write = (name: string, content: string) => fs.writeFileSync(path.join(getDataFolderPath("shows"), `${name}.show`), content)

beforeEach(() => {
    folder.path = fs.mkdtempSync(path.join(os.tmpdir(), "shows-test-"))
    store.CACHE = { text: { song: "x", slides: "x", known: "x", broken: "x" } }
})
afterEach(() => fs.rmSync(folder.path, { recursive: true, force: true }))

describe("the kind of the shows in an old list", () => {
    it.each([
        ["loadShows", () => loadShows(true)],
        ["loadShowsAsync", () => loadShowsAsync(true)]
    ])("%s reads them once more", async (_name, load) => {
        // never use the real data
        expect(getDataFolderPath("shows").startsWith(folder.path)).toBe(true)

        write("Song", JSON.stringify(["song", show("Song", "verse")]))
        write("Slides", JSON.stringify(["slides", show("Slides", "intro")]))
        // the list has it already, so the file is not read
        write("Known", JSON.stringify(["known", show("Known", "verse")]))
        write("Broken", "{")
        write("New", JSON.stringify(["new", show("New", "chorus")]))
        store.SHOWS = { song: cached("Song", { locked: true }), slides: cached("Slides"), known: cached("Known", { hasSongParts: false }), broken: cached("Broken") }

        const shows: any = await load()
        expect(shows.song).toEqual({ ...store.SHOWS.song, hasSongParts: true })
        expect(shows.slides.hasSongParts).toBe(false)
        expect(shows.known.hasSongParts).toBe(false)
        expect(shows.broken).toEqual({ ...store.SHOWS.broken, hasSongParts: false })
        expect(shows.new.hasSongParts).toBe(true)
    })
})
