import { beforeEach, describe, expect, it, vi } from "vitest"

type Bounds = { x: number; y: number; width: number; height: number }

const mocks = vi.hoisted(() => ({
    displays: [] as { id: number; internal: boolean; bounds: any }[],
    app: { x: 0, y: 0, width: 1920, height: 1080 },
    outputs: {} as { [id: string]: any },
    sent: [] as any[]
}))

vi.mock("electron", () => ({ screen: { getAllDisplays: () => mocks.displays } }))
vi.mock("../..", () => ({ mainWindow: { isDestroyed: () => false, getBounds: () => mocks.app }, toApp: (_channel: string, msg: any) => mocks.sent.push(msg) }))
vi.mock("./OutputAlwaysOnTop", () => ({ setOutputAlwaysOnTop: () => null }))
vi.mock("./OutputBounds", () => ({ OutputBounds: { disableWindowMoveListener: () => null, updateBounds: ({ id, bounds }: any) => mocks.outputs[id].window.setBounds(bounds) } }))
vi.mock("../OutputHelper", () => ({
    OutputHelper: {
        getOutput: (id: string) => mocks.outputs[id],
        getKeys: () => Object.keys(mocks.outputs),
        Bounds: { updateBounds: ({ id, bounds }: any) => mocks.outputs[id].window.setBounds(bounds) },
        Lifecycle: { boundsChanged: ({ id, bounds }: any) => mocks.outputs[id].window.setBounds(bounds) }
    }
}))

import { OutputVisibility } from "./OutputVisibility"

const laptop = { id: 1, internal: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const projector = { id: 2, internal: false, bounds: { x: 1920, y: 0, width: 1280, height: 720 } }
const NEW_PLACE = { x: 0, y: 0, width: 1920, height: 1080 }

function addOutput(id: string, bounds: Bounds, data: any = {}) {
    const state = { visible: false, bounds, shownAt: null as Bounds | null }
    const window = {
        isDestroyed: () => false,
        isVisible: () => state.visible,
        isAlwaysOnTop: () => true,
        getBounds: () => state.bounds,
        setBounds: (a: Bounds) => {
            state.bounds = a
            mocks.outputs[id].intendedBounds = a
        },
        showInactive: () => {
            state.visible = true
            state.shownAt = state.bounds
        },
        moveTop: () => null,
        setKiosk: () => null,
        hide: () => (state.visible = false)
    }
    mocks.outputs[id] = { window, intendedBounds: bounds, ...data }
    return { state, output: { id, bounds, screen: null, enabled: true, ...data } as any }
}

const moves = () => mocks.sent.filter((a) => a.channel === "MOVE").map((a) => a.data)

beforeEach(() => {
    mocks.displays = [laptop, projector]
    mocks.app = { ...laptop.bounds }
    mocks.outputs = {}
    mocks.sent = []
})

describe("toggleOutput", () => {
    it("opens a new output on the monitor without the app, and tells the app", () => {
        const { state, output } = addOutput("a", NEW_PLACE)
        expect(OutputVisibility.toggleOutput(output, true, true, true)).toBe(true)
        expect(state.shownAt).toEqual(projector.bounds)
        expect(moves()).toEqual([{ id: "a", bounds: projector.bounds, screen: "2" }])
    })

    it("fills the first monitor when the app is on the second", () => {
        mocks.displays = [{ ...laptop, bounds: { x: 0, y: 0, width: 2560, height: 1440 } }, projector]
        mocks.app = { ...projector.bounds }
        const { state, output } = addOutput("a", NEW_PLACE)
        expect(OutputVisibility.toggleOutput(output, true, false, true)).toBe(true)
        expect(state.shownAt).toEqual({ x: 0, y: 0, width: 2560, height: 1440 })
    })

    it("uses the other monitor when the app was moved to the saved one", () => {
        mocks.app = { ...projector.bounds }
        const { state, output } = addOutput("a", projector.bounds, { screen: "2" })
        expect(OutputVisibility.toggleOutput(output, true, false, true)).toBe(true)
        expect(state.shownAt).toEqual(laptop.bounds)
        expect(moves()).toEqual([{ id: "a", bounds: laptop.bounds, screen: "1" }])
    })

    it("keeps a place on another monitor", () => {
        const place = { x: 2000, y: 100, width: 640, height: 360 }
        const { state, output } = addOutput("a", place)
        expect(OutputVisibility.toggleOutput(output, true, false, true)).toBe(true)
        expect(state.shownAt).toEqual(place)
        expect(moves()).toEqual([])
    })

    it("turns nothing on with one monitor, without a message", () => {
        mocks.displays = [laptop]
        const { state, output } = addOutput("a", NEW_PLACE)
        expect(OutputVisibility.toggleOutput(output, true, true, true)).toBe(false)
        expect(state.visible).toBe(false)
        expect(mocks.sent).toEqual([])
    })

    it("never covers the app with one monitor, also when its window is small", () => {
        mocks.displays = [laptop]
        mocks.app = { x: 100, y: 100, width: 800, height: 600 }
        const small = addOutput("a", NEW_PLACE)
        expect(OutputVisibility.toggleOutput(small.output, true, false, true)).toBe(false)

        mocks.outputs = {}
        const unplugged = addOutput("a", projector.bounds, { screen: "2" })
        expect(OutputVisibility.toggleOutput(unplugged.output, true, false, true)).toBe(false)
        expect(unplugged.state.visible).toBe(false)
    })

    it("does not move locked outputs, or one of many", () => {
        const locked = addOutput("a", NEW_PLACE, { boundsLocked: true })
        expect(OutputVisibility.toggleOutput(locked.output, true, false, false)).toBe(true)
        expect(locked.state.shownAt).toEqual(NEW_PLACE)

        const { output } = addOutput("b", NEW_PLACE)
        expect(OutputVisibility.resolveOutputBounds(output, true)).toEqual(NEW_PLACE)
        expect(moves()).toEqual([])
    })
})

describe("an unplugged monitor", () => {
    it("turns off only what was on it", () => {
        const church = addOutput("a", projector.bounds)
        const other = addOutput("b", { x: 3200, y: 0, width: 1280, height: 720 })
        church.state.visible = other.state.visible = true

        OutputVisibility.hideOutputsOnDisplay(projector)
        expect(church.state.visible).toBe(false)
        expect(other.state.visible).toBe(true)
        expect(mocks.sent).toEqual([{ channel: "OUTPUT_STATE", data: [{ id: "a", active: false }] }])
    })

    it("turns the output off when the app was moved under it", () => {
        const { state } = addOutput("a", projector.bounds)
        state.visible = true
        OutputVisibility.hideOutputsOverApp()
        expect(state.visible).toBe(true)

        mocks.app = { x: 1950, y: 50, width: 800, height: 600 }
        OutputVisibility.hideOutputsOverApp()
        expect(state.visible).toBe(false)
    })
})
