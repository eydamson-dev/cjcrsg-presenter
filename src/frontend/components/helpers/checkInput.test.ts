import { beforeEach, describe, expect, it, vi } from "vitest"
import { activeProject } from "../../stores"
import { checkInput } from "./showActions"

// only checkInput is tested: the rest of the app that showActions.ts loads is left out
vi.mock("pdfjs-dist", () => ({}))
vi.mock("../../audio/audioFading", () => ({}))
vi.mock("../bible/openBible", () => ({}))
vi.mock("../../audio/audioMicrophone", () => ({}))
vi.mock("../../audio/audioPlayer", () => ({}))
vi.mock("../../IPC/main", () => ({}))
vi.mock("../../utils/common", () => ({}))
vi.mock("../../utils/dynamicTXT", () => ({}))
vi.mock("../../utils/request", () => ({}))
vi.mock("../../utils/rss", () => ({}))
vi.mock("../actions/actions", () => ({}))
vi.mock("../drawer/pages/interactions", () => ({}))
vi.mock("../drawer/timers/timers", () => ({}))
vi.mock("../edit/scripts/itemHelpers", () => ({}))
vi.mock("../edit/scripts/textStyle", () => ({}))
vi.mock("../output/clear", () => ({}))
vi.mock("../present/heldEdits", () => ({}))
vi.mock("../present/ownBackground", () => ({}))
vi.mock("../present/presentScreen", () => ({}))
vi.mock("./array", () => ({}))
vi.mock("./media", () => ({}))
vi.mock("./output", () => ({}))
vi.mock("./OutputHelper", () => ({}))
vi.mock("./randomValue", () => ({}))
vi.mock("./setShow", () => ({}))
vi.mock("./show", () => ({}))
vi.mock("./shows", () => ({}))
vi.mock("./time", () => ({}))
vi.mock("./timerTick", () => ({}))

// an arrow key that is taken for the service list is used up (preventDefault)
function arrow(field: string | null, defaultPrevented = false) {
    const target = { closest: (selector: string) => (field && selector.split(/, |:/).includes(field) ? {} : null) }
    return { key: "ArrowDown", target, defaultPrevented, preventDefault: vi.fn() }
}

describe("arrow keys and the service list", () => {
    beforeEach(() => {
        vi.stubGlobal("document", { activeElement: null })
        activeProject.set("service")
    })

    it("leaves a key alone that was used already", () => {
        const e = arrow(null, true)
        checkInput(e)
        expect(e.preventDefault).not.toHaveBeenCalled()
    })

    it.each(["input", "textarea", "select", "[contenteditable]"])("leaves a key in %s alone", (field) => {
        const e = arrow(field)
        checkInput(e)
        expect(e.preventDefault).not.toHaveBeenCalled()
    })

    it("moves in the service list outside a field", () => {
        const e = arrow(null)
        checkInput(e)
        expect(e.preventDefault).toHaveBeenCalled()
    })
})
