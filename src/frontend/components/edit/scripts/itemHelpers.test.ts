import { writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ store: vi.fn(), history: vi.fn() }))
vi.mock("../../../stores", () => Object.fromEntries(["activeEdit", "activePopup", "activeShow", "activeStage", "activeTimers", "allOutputs", "audioChannelsData", "os", "outputs", "outputSlideCache", "overlays", "popupData", "refreshEditSlide", "showsCache", "stageShows", "templates", "timers", "variables"].map((id) => [id, writable({})])))
vi.mock("../../../../types/Channels", () => ({ OUTPUT: "OUTPUT" }))
vi.mock("../../../audio/audioMicrophone", () => ({ AudioMicrophone: {} }))
vi.mock("../../../IPC/main", () => ({ destroyMain: vi.fn(), receiveToMain: vi.fn(), sendMain: vi.fn() }))
vi.mock("../../../utils/common", () => ({ isOutputWindow: () => false }))
vi.mock("../../../utils/request", () => ({ send: vi.fn() }))
vi.mock("../../../values/extensions", () => ({ mediaExtensions: [] }))
vi.mock("../../actions/actions", () => ({ addSlideAction: vi.fn() }))
vi.mock("../../drawer/timers/timers", () => ({ createNewTimer: vi.fn(), getCurrentTimerValue: vi.fn() }))
vi.mock("../../helpers/history", () => ({ history: mocks.history }))
vi.mock("../../helpers/output", () => ({ getFirstActiveOutput: vi.fn(), getStageOutputId: vi.fn(), isOutputBound: vi.fn() }))
vi.mock("../../helpers/show", () => ({ getLayoutRef: () => [] }))
vi.mock("../../helpers/showActions", () => ({ dynamicValueText: vi.fn(), getVariableValue: vi.fn(), replaceDynamicValues: vi.fn() }))
vi.mock("../../helpers/shows", () => ({ _show: vi.fn() }))
vi.mock("../../helpers/style", () => ({ getStyles: () => ({}), removeText: vi.fn() }))
vi.mock("../../present/itemTarget", () => ({ storeTargetItems: mocks.store }))
vi.mock("../values/boxes", () => ({ itemBoxes: {} }))
vi.mock("./autoPosition", () => ({ getLikelyPosition: (_items: any, style: string) => style }))
vi.mock("./textStyle", () => ({ getItemText: vi.fn(), setCaret: vi.fn() }))

import * as stores from "../../../stores"
import { addItem } from "./itemHelpers"

const { activeEdit, overlays, templates } = stores as any
const old = { type: "clock", style: "" }

beforeEach(() => {
    vi.clearAllMocks()
    templates.set({ t: { items: [old] } })
    overlays.set({ t: { items: [old] } })
})

describe("adding an item", () => {
    it("stores it in a template the way that keeps the screen while the outputs are locked", () => {
        activeEdit.set({ id: "t", type: "template", items: [] })
        addItem("clock")
        expect(mocks.history).not.toHaveBeenCalled()
        const [target, items] = mocks.store.mock.calls[0]
        expect(target).toEqual({ type: "template", id: "t" })
        expect(items.map((item: any) => item.type)).toEqual(["clock", "clock"])
        expect(items[0]).toEqual(old)

        addItem("web", null, {}, "", null, 0)
        expect(mocks.store.mock.calls[1][1].map((item: any) => item.type)).toEqual(["web", "clock"])
    })

    it("stores it in an overlay as before", () => {
        activeEdit.set({ id: "t", type: "overlay", items: [] })
        addItem("clock")
        expect(mocks.store).not.toHaveBeenCalled()
        expect(mocks.history.mock.calls[0][0].location).toEqual({ page: "edit", id: "overlay" })
    })
})
