import { describe, expect, it, vi } from "vitest"

vi.mock("../drawer/bible/scripture", () => ({
    // the same as the real one
    getShortBibleName: (text: string) => {
        const name = text
            .replace(/[^a-zA-Z ]+/g, "")
            .trim()
            .replaceAll(/\s+/g, " ")
        return (name.split(" ").length < 2 ? name.slice(0, 3) : name.split(" ").reduce((current, word) => (current += word[0] || ""), "")) || "B"
    }
}))

import { getBibleGroups, getBibleRow, getShortName } from "./bibles"

const bible = (name: string, language?: string, more = {}) => ({ name, metadata: language ? { language } : undefined, ...more })
const ids = (list: { id: string }[]) => list.map((a) => a.id)

describe("getBibleRow", () => {
    const six = Object.fromEntries(["F", "B", "A", "E", "C", "D"].map((a) => [a, bible(`${a} Bible`)]))

    it("shows the first five without stars", () => {
        expect(ids(getBibleRow(six, "A"))).toEqual(["A", "B", "C", "D", "E"])
    })

    it("always has the open Bible", () => {
        expect(ids(getBibleRow(six, "F"))).toEqual(["A", "B", "C", "D", "E", "F"])
        expect(ids(getBibleRow({ ...six, C: bible("C Bible", "", { favorite: true }) }, "F"))).toEqual(["C", "F"])
    })

    it("has only the starred ones, and the open one once", () => {
        const starred = { ...six, D: bible("D Bible", "", { favorite: true }) }
        expect(ids(getBibleRow(starred, "D"))).toEqual(["D"])
        expect(ids(getBibleRow(starred, "removed"))).toEqual(["D"])
        expect(getBibleRow({}, "")).toEqual([])
    })

    it("keeps the year, and leaves out words that are not in the usual short name", () => {
        const row = getBibleRow({ a: bible("Reina Valera 1909"), b: bible("Reina Valera (1960)"), c: bible("2001 Translation"), d: bible("King James (Authorised) Version"), e: bible("The Holy Bible, American Standard Version") }, "a")
        expect(Object.fromEntries(row.map((a) => [a.id, a.shortName]))).toMatchObject({ a: "RV1909", b: "RV1960", c: "Tra", d: "KJV", e: "ASV" })
    })

    it("uses short names, also of the own name, and keeps the name of a collection", () => {
        const row = getBibleRow({ a: bible("King James Version"), b: bible("x", "", { customName: "World English Bible" }), c: bible("KJV + WEB", "", { collection: { versions: ["a", "b"] } }), d: bible("和合本") }, "a")
        expect(Object.fromEntries(row.map((a) => [a.id, a.shortName]))).toEqual({ a: "KJV", b: "WEB", c: "KJV + WEB", d: "和合本" })
    })
})

describe("getBibleGroups", () => {
    const all = {
        kjv: bible("King James Version", "eng"),
        web: bible("World English Bible", "EN"),
        lsg: bible("Louis Segond", "fra"),
        rv: bible("Reina Valera", "es", { favorite: true }),
        none: bible("No Language"),
        odd: bible("Odd One", "qqq"),
        long: bible("Long Code", "English"),
        und: bible("Undecided", "und"),
        two: bible("KJV + RV", "", { collection: { versions: ["kjv", "rv"] } })
    }

    it("groups by language, with two together and the others last", () => {
        const groups = getBibleGroups(all, "", "en_GB")
        expect(groups.map((a) => a.name)).toEqual(["English", "Spanish", "French", "bible.two_together", "bible.other_bibles"])
        expect(ids(groups[0].bibles)).toEqual(["kjv", "web"])
        expect(ids(groups[4].bibles)).toEqual(["long", "none", "odd", "und"])
    })

    it("finds by the short and the full name", () => {
        expect(ids(getBibleGroups(all, " web ", "en").flatMap((a) => a.bibles))).toEqual(["web"])
        expect(ids(getBibleGroups(all, "segond", "en").flatMap((a) => a.bibles))).toEqual(["lsg"])
        expect(getBibleGroups(all, "nothing like it", "en")).toEqual([])
    })

    it("still finds the first name of a renamed Bible", () => {
        expect(getBibleGroups({ a: bible("King James Version", "eng", { customName: "Church" }) }, "james", "en")).toHaveLength(1)
    })
})

it("keeps the name of two together", () => {
    expect(getShortName("KJV + RV1909")).toBe("KJV + RV1909")
})
