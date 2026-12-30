import { describe, expect, it, vi } from "vitest"
import { outputs, showsCache } from "../../stores"
import { changeShownBackground, setOutput } from "./output"
import { updateOut } from "./showActions"

// only what decides the background is real, the rest of the app can not be loaded in a test
vi.mock("./output", () => ({ setOutput: vi.fn(), changeShownBackground: vi.fn(), resolveOutputId: (id: string) => id, getActiveOutputs: () => ["main"], isOutCleared: vi.fn() }))
vi.mock("./media", () => ({ getExtension: () => "", getMediaType: () => "video", getMedia: vi.fn(), getMediaStyle: () => ({}), getFileName: (path: string) => path, removeExtension: (name: string) => name }))
vi.mock("pdfjs-dist", () => ({ getDocument: vi.fn(), GlobalWorkerOptions: vi.fn() }))
vi.mock("../../audio/audioFading", () => ({ clearAudio: vi.fn() }))
vi.mock("../bible/openBible", () => ({ openItemPage: vi.fn() }))
vi.mock("../../audio/audioMicrophone", () => ({ AudioMicrophone: vi.fn() }))
vi.mock("../../audio/audioPlayer", () => ({ AudioPlayer: vi.fn() }))
vi.mock("../../IPC/main", () => ({ requestMain: vi.fn(), sendMain: vi.fn() }))
vi.mock("../../utils/common", () => ({ isMainWindow: vi.fn(), isOutputWindow: vi.fn() }))
vi.mock("../../utils/dynamicTXT", () => ({ convertTXTToString: vi.fn(), getTXT: vi.fn() }))
vi.mock("../../utils/request", () => ({ send: vi.fn() }))
vi.mock("../../utils/rss", () => ({ convertRSSToString: vi.fn(), getRSS: vi.fn() }))
vi.mock("../actions/actions", () => ({ runAction: vi.fn(), slideHasAction: vi.fn() }))
vi.mock("../drawer/pages/interactions", () => ({ getInteraction: vi.fn() }))
vi.mock("../drawer/timers/timers", () => ({ getCurrentTimerValue: vi.fn(), getTimeUntilClock: vi.fn(), playPauseGlobal: vi.fn() }))
vi.mock("../edit/scripts/itemHelpers", () => ({ getDynamicValue: vi.fn() }))
vi.mock("../edit/scripts/textStyle", () => ({ getTextLines: vi.fn() }))
vi.mock("../output/clear", () => ({ clearBackground: vi.fn(), clearOverlays: vi.fn(), clearTimers: vi.fn() }))
vi.mock("../present/heldEdits", () => ({ forgetPlaying: vi.fn(), releaseHeld: vi.fn() }))
vi.mock("../present/ownBackground", () => ({ isLeftOverBackground: vi.fn() }))
vi.mock("../present/presentScreen", () => ({ isEditingSlides: vi.fn() }))
vi.mock("./OutputHelper", () => ({ OutputHelper: vi.fn() }))
vi.mock("./randomValue", () => ({ getSetChars: vi.fn() }))
vi.mock("./setShow", () => ({ loadShows: vi.fn() }))
vi.mock("./show", () => ({ getCustomMetadata: vi.fn(), getGroupName: vi.fn(), getLayoutRef: vi.fn() }))
vi.mock("./time", () => ({ addZero: vi.fn(), getMonthName: vi.fn(), getWeekday: vi.fn(), joinTime: vi.fn(), joinTimeBig: vi.fn(), secondsToTime: vi.fn() }))
vi.mock("./timerTick", () => ({ stopTimers: vi.fn() }))

describe("background of a slide", () => {
    it("has what the output needs when the online video is removed from the Media tab", async () => {
        const data = { type: "youtube", id: "abc12345678", name: "Sea" }
        showsCache.set({ song: { slides: { a: { items: [] } }, layouts: {}, media: { m: { path: "rid", name: "Sea", type: "player", data } }, settings: {} } } as any)
        outputs.set({ main: { enabled: true, active: true, out: {} } } as any)

        updateOut("song", 0, [{ id: "a", data: { background: "m" } }] as any, true, "main")

        await vi.waitFor(() => expect(setOutput).toHaveBeenCalledWith("background", expect.objectContaining({ type: "player", data }), false, "main"))
    })
    it("gets another style without starting again, and nothing happens when it is the same", async () => {
        const show = (style?: object) => ({ slides: { a: { items: [] } }, layouts: {}, media: { m: { path: "rid", type: "player", style } }, settings: {} })
        const play = async (showId: string) => {
            vi.clearAllMocks()
            updateOut(showId, 0, [{ id: "a", data: { background: "m" } }] as any, true, "main")
            await new Promise((resolve) => setTimeout(resolve, 20))
        }
        showsCache.set({ dimmed: show({ dim: 40 }), plain: show() } as any)
        outputs.set({ main: { enabled: true, active: true, out: { background: { path: "rid", showId: "dimmed", loop: true, style: { dim: 40 } } } } } as any)

        await play("dimmed")
        expect(changeShownBackground).not.toHaveBeenCalled()
        await play("plain")
        expect(changeShownBackground).toHaveBeenCalledWith("main", { showId: "plain", loop: true, style: undefined })
        expect(setOutput).not.toHaveBeenCalledWith("background", expect.anything(), false, "main")
    })
})
