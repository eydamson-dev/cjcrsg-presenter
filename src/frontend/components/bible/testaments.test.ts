import { describe, expect, it } from "vitest"
import { getTestaments } from "./testaments"

const books = (...categories: string[]) =>
    categories.map((category, i) => ({
        number: i + 1,
        name: "Book " + (i + 1),
        color: "",
        category
    }))
const groups = (...categories: string[]) => getTestaments(books(...categories)).map((a) => [a.title, a.books.map((b) => b.index)])

describe("getTestaments", () => {
    it("splits at the first book of the new testament", () => {
        expect(groups("law", "poetry", "gospels", "letters")).toEqual([
            ["bible.old_testament", [0, 1]],
            ["bible.new_testament", [2, 3]]
        ])
    })

    it("has only the heading of the testament it has", () => {
        expect(groups("gospels", "letters")).toEqual([["bible.new_testament", [0, 1]]])
        expect(groups("letters", "prophecy")).toEqual([["bible.new_testament", [0, 1]]])
        expect(groups("law", "poetry")).toEqual([["bible.old_testament", [0, 1]]])
    })

    it("has no heading when the testaments are not known", () => {
        expect(groups("", "")).toEqual([["", [0, 1]]])
        expect(groups()).toEqual([])
    })
})
