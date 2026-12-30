import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const releaseHeld = vi.hoisted(() => vi.fn())
vi.mock("../../../stores", () => ({ activeTimers: writable([]), events: writable({}), showsCache: writable({}), timers: writable({}) }))
vi.mock("../../actions/actions", () => ({ customActionActivation: vi.fn() }))
vi.mock("../../edit/scripts/itemHelpers", () => ({ getDynamicValue: vi.fn() }))
vi.mock("../../helpers/array", () => ({}))
vi.mock("../../helpers/shows", () => ({}))
vi.mock("../../helpers/time", () => ({}))
vi.mock("../../present/heldEdits", () => ({ releaseHeld, TIMER_TIMES: ["start", "end", "startDynamic", "endDynamic"] }))

import * as stores from "../../../stores"
import { playPauseGlobal } from "./timers"

const { activeTimers, timers } = stores as any
const timer = { name: "Start", type: "counter", start: 300, end: 0 }
const active = () => (get(activeTimers) as any[]).map(({ start, currentTime, paused }) => ({ start, currentTime, paused }))

beforeEach(() => {
    vi.clearAllMocks()
    timers.set({ t: timer })
    activeTimers.set([{ ...timer, id: "t", currentTime: 120, paused: false }])
})

describe("a timer that is started again", () => {
    it("goes on when its time is the same", () => {
        playPauseGlobal("t", timer, true)
        expect(active()).toEqual([{ start: 300, currentTime: 120, paused: false }])
    })
    it("begins with the new time when that was changed", () => {
        timers.set({ t: { ...timer, start: 600 } })
        playPauseGlobal("t", timer, true)
        expect(releaseHeld).toHaveBeenCalledWith(["t"])
        expect(active()).toEqual([{ start: 600, currentTime: 600, paused: false }])
    })
    it("is only paused after a change, and the change still waits", () => {
        timers.set({ t: { ...timer, start: 600 } })
        playPauseGlobal("t", timer)
        expect(releaseHeld).not.toHaveBeenCalled()
        expect(active()).toEqual([{ start: 300, currentTime: 120, paused: true }])
    })
})
