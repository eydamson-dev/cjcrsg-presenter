import { describe, expect, it } from "vitest"
import { suggestServiceName } from "./serviceName"

const FRIDAY = new Date(2026, 11, 25, 17, 0)

describe("suggested service name", () => {
    it("is the next Sunday", () => {
        expect(suggestServiceName("Sunday service", [], FRIDAY, "en")).toBe("Sunday service, Dec 27")
    })

    it("is today on a Sunday", () => {
        expect(suggestServiceName("Sunday service", [], new Date(2026, 11, 27, 8, 0), "en")).toBe("Sunday service, Dec 27")
    })

    it("skips the Sundays that have a service", () => {
        expect(suggestServiceName("Sunday service", ["Sunday service, Dec 27", "Sunday service, Jan 3", "Prayer meeting"], FRIDAY, "en")).toBe("Sunday service, Jan 10")
    })

    it("writes the day like the language does", () => {
        expect(suggestServiceName("Sunday service", [], FRIDAY, "en_GB")).toBe("Sunday service, 27 Dec")
        expect(suggestServiceName("Sunday service", [], FRIDAY, "not a language")).toContain("Sunday service, ")
    })

    it("does not change the given date", () => {
        const today = new Date(FRIDAY)
        suggestServiceName("Sunday service", [], today, "en")
        expect(today.getTime()).toBe(FRIDAY.getTime())
    })
})
