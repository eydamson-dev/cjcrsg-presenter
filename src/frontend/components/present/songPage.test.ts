import { describe, expect, it } from "vitest"
import { cleanUpLyrics, countRepeats, countWrittenParts, getNameLines, readPage, readParts, readSong, writePage, writeSong } from "./songPage"

const SONG = "[Verse]\nOne\nTwo\n\nThree\n\n[Chorus]\nSing\n\n[Verse]\nFour\n\n[Chorus]\nSing\n\n[Bridge]\nHigh\n\n[Chorus]\nSing"
const PAGE = "[Verse 1]\nOne\nTwo\n\nThree\n\n[Chorus]\nSing\n\n[Verse 2]\nFour\n\n[Bridge]\nHigh"

const isPartName = (name: string) => ["verse", "chorus", "bridge", "break"].includes(name.toLowerCase())
const edit = (change: (page: string) => string, song = SONG) => writeSong(readPage(change(writePage(readSong(song))), readSong(song), isPartName))
const names = (song: string) => readParts(song).map((part) => part.name + (part.slides[0] ? " " + part.slides[0].split("\n")[0] : ""))

describe("lyrics page", () => {
    it("shows every part once, with a number if there are more of them", () => {
        expect(writePage(readSong(SONG))).toBe(PAGE)
        expect(writePage(readSong(SONG), undefined, false)).toBe(PAGE.replace("[Verse 1]", "[Verse]").replace("[Verse 2]", "[Verse]"))
    })

    it("writes known names without brackets", () => {
        const page = writePage(readSong("[Verse]\nOne\n\n[My part]\nTwo\n\n[Verse]\nThree"), isPartName)
        expect(page).toBe("Verse 1\nOne\n\n[My part]\nTwo\n\nVerse 2\nThree")
        expect(getNameLines(page, isPartName)).toEqual([true, false, false, true, false, false, true, false])
        expect(writeSong(readPage(page, readSong("[Verse]\nOne\n\n[My part]\nTwo\n\n[Verse]\nThree"), isPartName))).toBe("[Verse]\nOne\n\n[My part]\nTwo\n\n[Verse]\nThree")
    })

    it("keeps lyrics that look like a part name", () => {
        const song = "[Verse]\nBreak\nevery chain\n\nChorus"
        const page = writePage(readSong(song), isPartName)
        expect(getNameLines(page, isPartName)).toEqual([true, false, false, false, false])
        expect(writeSong(readPage(page, readSong(song), isPartName))).toBe(song)
    })

    it("counts the parts as they are written, also after a change", () => {
        const page = writePage(readSong(SONG), isPartName).replace("Sing", "Hum")
        const song = readPage(page, readSong(SONG), isPartName)
        expect(countWrittenParts(page, song, isPartName)).toEqual([1, 3, 1, 1])
    })

    it("knows how many times a part is sung", () => {
        expect(countRepeats(readSong(SONG))).toEqual([1, 3, 1, 1])
    })

    it("keeps the song the same when nothing is changed", () => {
        expect(edit((page) => page)).toBe(SONG)
        expect(edit((page) => page + "\n\n\n")).toBe(SONG)
    })

    it("changes a repeated part everywhere it is sung", () => {
        expect(edit((page) => page.replace("Sing", "Sing loud"))).toBe(SONG.replaceAll("Sing", "Sing loud"))
    })

    it("changes two parts at the same time", () => {
        expect(edit((page) => page.replace("Sing", "Hum").replace("Four", "Five"))).toBe(SONG.replaceAll("Sing", "Hum").replace("Four", "Five"))
    })

    it("keeps the order when a part gets a new name", () => {
        expect(edit((page) => page.replace("[Bridge]", "[Verse]"))).toBe(SONG.replace("[Bridge]", "[Verse]"))
    })

    it("sings a new part where it is written", () => {
        expect(names(edit((page) => page.replace("[Chorus]", "[Pre-chorus]\nReady\n\n[Chorus]")))).toEqual(["Verse One", "Pre-chorus Ready", "Chorus Sing", "Verse Four", "Chorus Sing", "Bridge High", "Chorus Sing"])
        expect(names(edit((page) => page + "\n\nOutro:\nBye".replace("Outro:", "[Outro]")))).toEqual(["Verse One", "Chorus Sing", "Verse Four", "Chorus Sing", "Bridge High", "Chorus Sing", "Outro Bye"])
    })

    it("sings a part again when only its name is written", () => {
        expect(names(edit((page) => page + "\n\nChorus"))).toEqual(["Verse One", "Chorus Sing", "Verse Four", "Chorus Sing", "Bridge High", "Chorus Sing", "Chorus Sing"])
        expect(names(edit((page) => page + "\n\n[Verse 1]")).pop()).toBe("Verse One")
    })

    it("removes a part, without singing the chorus twice in a row", () => {
        expect(names(edit((page) => page.replace("[Verse 2]\nFour\n\n", "")))).toEqual(["Verse One", "Chorus Sing", "Bridge High", "Chorus Sing"])
    })

    it("follows a part that is moved on the page", () => {
        const moved = edit((page) => page.replace("[Verse 2]\nFour\n\n", "").replace("[Chorus]", "[Verse 2]\nFour\n\n[Chorus]"))
        expect(names(moved)).toEqual(["Verse One", "Verse Four", "Chorus Sing", "Bridge High", "Chorus Sing"])
    })

    it("uses the order of a whole new text", () => {
        const pasted = "Verse 1\nA\n\nChorus:\nB\n\nVerse 2\nC\n\nChorus\nB\n\nBridge\nD\n\nChorus"
        expect(names(edit(() => pasted))).toEqual(["Verse A", "Chorus B", "Verse C", "Chorus B", "Bridge D", "Chorus B"])
    })

    it("does not read a line of the lyrics as a part", () => {
        expect(edit((page) => page.replace("One\nTwo", "One\nChorus"))).toBe(SONG.replace("One\nTwo", "One\nChorus"))
        expect(readParts("[#1]\nHello\n[#2]\nHola")).toEqual([{ name: "", number: 0, slides: ["[#1]\nHello\n[#2]\nHola"] }])
    })

    it("keeps parts and slides without words", () => {
        const song = "[Break]\n \n\n[Verse]\n \n\nOne"
        expect(edit((page) => page, song)).toBe(song)
        expect(readParts("[Verse]\n\nOne")).toEqual([{ name: "Verse", number: 0, slides: ["One"] }])
    })

    it("works with an empty page", () => {
        expect(edit(() => "")).toBe("")
        expect(edit((page) => page + "Hello", "")).toBe("Hello")
    })
})

describe("clean up lyrics", () => {
    it("tidies every line", () => {
        expect(cleanUpLyrics("[Verse 1]\n  hello   there,\nyou. \n\n\n\n[C]sing [G]it;\nwait...")).toBe("[Verse 1]\nHello there\nYou\n\n[C]Sing [G]it\nWait...")
    })

    it("keeps names, numbers and other languages", () => {
        expect(cleanUpLyrics("(ñame it)\n10 thousand\n[#1:es]\nO!")).toBe("(Ñame it)\n10 thousand\n[#1:es]\nO!")
    })
})
