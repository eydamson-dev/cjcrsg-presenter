import { beforeEach, describe, expect, it, vi } from "vitest"

const sendMain = vi.hoisted(() => vi.fn())
vi.mock("../IPC/main", () => ({ sendMain }))

import { activePopup, errorHasOccurred, special } from "../stores"
import { askBeforeClose, mustAskBeforeClose } from "./closeQuestion"

beforeEach(() => {
    // ends the waiting of the test before
    activePopup.set("alert")
    activePopup.set(null)
    sendMain.mockReset()
    errorHasOccurred.set(false)
    special.set({})
})

describe("asking before the app closes", () => {
    it("asks after an error, also for Restart now", () => {
        errorHasOccurred.set(true)
        expect(mustAskBeforeClose(false)).toBe(true)
        expect(mustAskBeforeClose("restart")).toBe(true)
        expect(mustAskBeforeClose(true)).toBe(false)
    })

    it("does not ask Restart now without an error", () => {
        special.set({ showClosePopup: true })
        expect(mustAskBeforeClose(false)).toBe(true)
        expect(mustAskBeforeClose("restart")).toBe(false)
    })

    it("forgets the restart once when the question is cancelled", () => {
        askBeforeClose("restart")
        expect(sendMain).not.toHaveBeenCalled()
        activePopup.set(null)
        activePopup.set("about")
        activePopup.set(null)
        expect(sendMain.mock.calls).toEqual([["UPDATE_FORGET_RESTART"]])
    })

    it("keeps the restart when the app goes on to close", () => {
        askBeforeClose("restart")
        activePopup.set("alert")
        activePopup.set(null)
        expect(sendMain).not.toHaveBeenCalled()
    })
})
