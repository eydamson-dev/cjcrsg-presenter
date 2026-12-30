import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ load: vi.fn(), find: vi.fn(), wait: vi.fn() }))
vi.mock("../../../utils/common", () => ({ wait: mocks.wait }))
vi.mock("../../drawer/bible/scripture", () => ({ loadJsonBible: mocks.load }))
vi.mock("../bibleSearch", () => ({ findPlaces: mocks.find }))

import { getNote, getSentence, isSelection, readCards } from "./placeCards"

const place = { book: "Luke", chapter: 19, from: 9, to: 10, key: 10, note: "To seek and to save", source: "" as const, part: 0 }
const refs = [9, 10].map((verse) => ({ book: 42, chapter: 19, verse }))
const found = [{ refs, name: "Luke 19:9-10", text: "For the Son of man", place }]

beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.wait.mockReset().mockReturnValue(new Promise(() => {}))
    mocks.load.mockReset().mockResolvedValue({ data: { books: [{}] } })
    mocks.find.mockReset().mockResolvedValue(found)
})

describe("reading the cards", () => {
    it("has the places of the Bible", async () => {
        expect(await readCards("kjv", [place], { divider: ":" })).toEqual({ found, error: "" })
        expect(mocks.load).toHaveBeenCalledWith("kjv")
    })

    it("tells when the Bible is gone, fails or never answers", async () => {
        mocks.load.mockResolvedValueOnce(null)
        expect((await readCards("kjv", [place], {})).error).toBe("missing")

        mocks.find.mockRejectedValueOnce(new Error("no internet"))
        expect((await readCards("kjv", [place], {})).error).toBe("failed")

        mocks.load.mockReturnValueOnce(new Promise(() => {}))
        mocks.wait.mockResolvedValueOnce(undefined)
        expect((await readCards("kjv", [place], {})).error).toBe("failed")
    })
})

describe("the words of the app", () => {
    it("says when none of the places is in the Bible", () => {
        expect(getSentence({ text: "Here is one:", places: [place] }, 0)).toBe("bible.no_verses_for_that")
        expect(getSentence({ text: "", places: [] }, 0)).toBe("bible.no_verses_for_that")
    })

    it("keeps the sentence of the AI, except for notes", () => {
        expect(getSentence({ text: "I find Bible verses.", places: [] }, 0)).toBeNull()
        expect(getSentence({ text: "Here is one:", places: [place] }, 1)).toBeNull()
        expect(getSentence({ text: "Here", kind: "notes", places: [place] }, 1)).toBe("bible.notes_found_one")
        expect(getSentence({ text: "Here", kind: "notes", places: [place, place] }, 2)).toBe("bible.notes_found")
    })

    it("says where a place of the notes comes from", () => {
        const note = (source: "" | "notes" | "words" | "idea", part = 0) => getNote({ source, part })
        expect([note(""), note("notes"), note("words"), note("idea", 3), note("idea")]).toEqual([null, "bible.note_in_notes", "bible.note_words", "bible.note_idea", "bible.note_idea_general"])
    })
})

it("knows the card of the selected verses", () => {
    // the ids can be strings, in the order of the clicks
    expect(isSelection(refs, { book: "42", chapters: ["19"], verses: [["10", "9"]] })).toBe(true)
    expect(isSelection(refs, { book: 42, chapters: [19], verses: [["9"]] })).toBe(false)
    expect(isSelection(refs, { book: 42, chapters: [18], verses: [["9", "10"]] })).toBe(false)
    expect(isSelection(refs, undefined)).toBe(false)
    expect(isSelection([], undefined)).toBe(false)
})
