import { describe, expect, it } from "vitest"
import { defaultSettings } from "../../electron/data/defaults"
import { turnOnOutputFromStart } from "./outputOnFromStart"

describe("turnOnOutputFromStart", () => {
    it("is on in a new installation", () => {
        const settings = structuredClone(defaultSettings)
        expect(settings.autoOutput).toBe(true)

        turnOnOutputFromStart(settings)
        expect(settings.autoOutput).toBe(true)
        expect(settings.special.outputOnFromStart).toBe(true)
    })

    it("is switched on once for who has the app already", () => {
        const settings: any = { autoOutput: false, special: { hideCursor: true } }
        turnOnOutputFromStart(settings)
        expect(settings).toEqual({ autoOutput: true, special: { hideCursor: true, outputOnFromStart: true } })
    })

    it("stays off for who turned it off later", () => {
        const settings: any = { autoOutput: false, special: { outputOnFromStart: true } }
        turnOnOutputFromStart(settings)
        expect(settings.autoOutput).toBe(false)
    })
})
