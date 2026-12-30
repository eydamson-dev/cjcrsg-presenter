import { describe, expect, it, vi } from "vitest"

vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: () => null }))

import type { Timer } from "../../../types/Show"
import { changeKind, formatTime, getKind, parseTime, QUICK_MINUTES, readShadow, setSeconds, writeShadow, typedTime } from "./timerTools"

const timer: Timer = { name: "Break", type: "counter", start: 450, end: 0 }

describe("tools of a timer", () => {
    it("reads typed times", () => {
        expect(["7", "7:30", " 1:05:00 ", "90:00"].map(parseTime)).toEqual([420, 450, 3900, 5400])
        expect(["", "abc", "7:", "1:99", "-5", "1:2:3:4", "5.5"].map(parseTime)).toEqual(Array(7).fill(null))
        expect([450, 3900].map(formatTime)).toEqual(["7:30", "1:05:00"])
    })
    it("lights the button of the time, and none for another one", () => {
        const lit = (seconds: number) => QUICK_MINUTES.filter((minutes) => minutes * 60 === seconds)
        expect([lit(300), lit(450)]).toEqual([[5], []])
    })
    it("keeps the minutes when the kind is changed", () => {
        const clock = changeKind(timer, "time")
        expect(clock).toMatchObject({ type: "clock", time: "12:00", start: 450 })
        expect(changeKind(clock, "minutes")).toMatchObject({ type: "counter", start: 450, end: 0 })
    })
    it("never turns into one that counts up", () => {
        expect(setSeconds({ ...timer, start: 600, end: 300 }, 60)).toMatchObject({ start: 60, end: 0 })
    })
    it("knows which timers only have Edit", () => {
        const kinds = [timer, { ...timer, type: "pco_live" }, { ...timer, end: 900 }, { ...timer, startDynamic: "{$min}" }].map((a) => getKind(a as Timer))
        expect(kinds).toEqual(["minutes", "pco", "up", "variable"])
    })
    it("reads a shadow as it was written", () => {
        const shadow = { x: -3, y: 4, soft: 12, color: "rgb(0 0 0 / 0.5)" }
        expect(readShadow(`text-shadow: ${writeShadow(shadow)};`)).toEqual(shadow)
    })
})

describe("a typed time", () => {
    it("goes to the timer it was typed for, when another one is selected first", () => {
        const store = vi.fn()
        const typing = typedTime(store)
        typing.type(["a"], 300, "1")
        typing.type(["b"], 300, "10:00")
        typing.select(["b"])
        typing.done()
        expect(store.mock.calls).toEqual([[["a"], 600]])
    })
    it("is not stored when it was cancelled", () => {
        const store = vi.fn()
        const typing = typedTime(store)
        typing.type(["a"], 300, "10:00")
        typing.cancel()
        typing.done()
        expect(store).not.toHaveBeenCalled()
    })
})
