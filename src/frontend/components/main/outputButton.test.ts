import { get } from "svelte/store"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const calls = vi.hoisted(() => ({
    requestMain: vi.fn(),
    send: vi.fn(),
    toggleOutputs: vi.fn()
}))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activePage: writable("show"),
        activePopup: writable(null),
        outputDisplay: writable(false),
        outputs: writable({}),
        popupData: writable({}),
        settingsTab: writable("general")
    }
})
vi.mock("../../IPC/main", () => ({ requestMain: calls.requestMain }))
vi.mock("../../utils/request", () => ({ send: calls.send }))
vi.mock("../helpers/array", () => ({
    keysToID: (object: any) => Object.entries(object).map(([id, a]: any) => ({ ...a, id })),
    sortByName: (list: any[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))
}))
vi.mock("../helpers/output", async () => {
    const { outputs } = (await import("../../stores")) as any
    return {
        getActiveOutputs: () => Object.keys(get(outputs) as any),
        toggleOutputs: calls.toggleOutputs
    }
})

import * as stores from "../../stores"
import { getMonitorOutputId, getMonitorRows, getOutputMonitor, moveToMonitor, pressOutputButton, sortMonitors, type Monitor } from "./outputButton"

const { activePopup, outputDisplay, outputs, popupData } = stores as any

function monitor(id: number, x: number, more: { y?: number; internal?: boolean; hasApp?: boolean } = {}) {
    return {
        id,
        internal: !!more.internal,
        hasApp: !!more.hasApp,
        bounds: { x, y: more.y || 0, width: 1920, height: 1080 }
    } as Monitor
}
const laptop = monitor(1, 0, { internal: true, hasApp: true })
const projector = monitor(2, 1920)
const tv = monitor(3, 3840)

const output = (more: any = {}) => ({
    name: "Screen",
    enabled: true,
    bounds: { ...projector.bounds },
    screen: "2",
    ...more
})

describe("pressOutputButton", () => {
    let clock = 0
    beforeAll(() => vi.useFakeTimers())
    afterAll(() => vi.useRealTimers())

    beforeEach(() => {
        // far from the press of the test before
        vi.setSystemTime((clock += 10000))
        calls.toggleOutputs.mockReset()
        calls.requestMain.mockReset().mockResolvedValue([laptop, projector])
        outputs.set({ a: output() })
        outputDisplay.set(false)
        activePopup.set(null)
        popupData.set({})
    })

    it("turns the output off without asking", async () => {
        outputDisplay.set(true)
        await pressOutputButton()

        expect(calls.toggleOutputs.mock.calls).toEqual([[null, { state: false }]])
        expect(calls.requestMain).not.toHaveBeenCalled()
        expect(get(activePopup)).toBe(null)
    })

    it("turns the output on when there are two monitors", async () => {
        await pressOutputButton()

        expect(calls.toggleOutputs.mock.calls).toEqual([[null, { state: true }]])
        expect(get(activePopup)).toBe(null)
    })

    it("opens the window and turns nothing on with one monitor", async () => {
        calls.requestMain.mockResolvedValue([laptop])
        await pressOutputButton()

        expect(calls.toggleOutputs).not.toHaveBeenCalled()
        expect(get(activePopup)).toBe("choose_screen")
        expect(get(popupData)).toEqual({ activateOutput: true })
    })

    it("turns the output on when the monitors are not told", async () => {
        calls.requestMain.mockResolvedValue(undefined)
        await pressOutputButton()

        expect(calls.toggleOutputs.mock.calls).toEqual([[null, { state: true }]])
    })

    it("forces the output on, and a forced press does not turn it off", async () => {
        await pressOutputButton(true)
        expect(calls.toggleOutputs.mock.calls).toEqual([[null, { force: true }]])
        expect(calls.requestMain).not.toHaveBeenCalled()

        calls.toggleOutputs.mockReset()
        vi.setSystemTime((clock += 10000))
        outputDisplay.set(true)
        await pressOutputButton(true)
        expect(calls.toggleOutputs).not.toHaveBeenCalled()
    })

    it("counts a double click once", async () => {
        outputDisplay.set(true)
        await pressOutputButton()
        vi.setSystemTime((clock += 500))
        await pressOutputButton()
        expect(calls.toggleOutputs).toHaveBeenCalledTimes(1)

        vi.setSystemTime((clock += 400))
        await pressOutputButton()
        expect(calls.toggleOutputs).toHaveBeenCalledTimes(2)
    })

    it("does not press again while the monitors are looked for", async () => {
        let answer: (list: Monitor[]) => void = () => {}
        calls.requestMain.mockReturnValue(new Promise((resolve) => (answer = resolve)))
        const first = pressOutputButton()
        vi.setSystemTime((clock += 2000))
        await pressOutputButton()
        answer([laptop, projector])
        await first

        expect(calls.requestMain).toHaveBeenCalledTimes(1)
        expect(calls.toggleOutputs).toHaveBeenCalledTimes(1)
    })

    it.each([{ invisible: true }, { boundsLocked: true }])("turns on an output that needs no second monitor: %o", async (kind) => {
        calls.requestMain.mockResolvedValue([laptop])
        outputs.set({ a: output(kind) })
        await pressOutputButton()

        expect(calls.toggleOutputs.mock.calls).toEqual([[null, { state: true }]])
        expect(get(activePopup)).toBe(null)
    })
})

describe("Choose monitor", () => {
    beforeEach(() => calls.send.mockReset())

    it("numbers the built in monitor first, then from left to right", () => {
        const left = monitor(4, -1920)
        expect(sortMonitors([tv, projector, laptop, left]).map((a) => a.id)).toEqual([1, 4, 2, 3])
    })

    it("puts monitors in their real places", () => {
        const above = monitor(5, 0, { y: -1080 })
        const lower = monitor(6, 1920, { y: 200 })
        expect(getMonitorRows([lower, laptop, above]).map((row) => row.map((a) => a.id))).toEqual([[5], [1, 6]])
        expect(getMonitorRows([])).toEqual([])
    })

    it("is for the first output that is on a monitor the church sees", () => {
        const list: any = {
            app: output({ name: "A", bounds: laptop.bounds }),
            stage: output({ name: "B", stageOutput: "x" }),
            off: output({ name: "C", enabled: false }),
            hidden: output({ name: "D", invisible: true }),
            church: output({ name: "E" })
        }
        expect(getMonitorOutputId(list, [laptop, projector])).toBe("church")
        expect(getMonitorOutputId(list, [laptop])).toBe("app")
        expect(getMonitorOutputId({}, [laptop])).toBe("")
    })

    it("finds the monitor of an output by its place, then by the saved monitor", () => {
        expect(getOutputMonitor(output({ screen: "3" }) as any, [laptop, projector, tv])?.id).toBe(2)
        expect(
            getOutputMonitor(
                output({
                    screen: "3",
                    bounds: { x: 9000, y: 0, width: 800, height: 600 }
                }) as any,
                [laptop, projector, tv]
            )?.id
        ).toBe(3)
        expect(getOutputMonitor(undefined, [laptop])).toBe(null)
    })

    it("sets only the place of the output", () => {
        calls.toggleOutputs.mockReset()
        outputs.set({ a: output() })
        moveToMonitor("a", tv)

        expect(get<any>(outputs).a).toMatchObject({
            bounds: tv.bounds,
            screen: "3"
        })
        expect(calls.send.mock.calls).toEqual([["OUTPUT", ["UPDATE_BOUNDS"], { id: "a", bounds: tv.bounds, screen: "3" }]])
        expect(calls.toggleOutputs).not.toHaveBeenCalled()
    })

    it("leaves a locked output, and never uses the app's monitor", () => {
        outputs.set({ a: output({ boundsLocked: true }), b: output() })
        moveToMonitor("a", tv)
        moveToMonitor("b", laptop)
        moveToMonitor("gone", tv)

        expect(calls.send).not.toHaveBeenCalled()
        expect(get<any>(outputs).b.screen).toBe("2")
    })
})
