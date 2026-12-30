import { get, writable } from "svelte/store"
import { describe, expect, it, vi } from "vitest"

vi.mock("../../stores", () =>
    Object.fromEntries(
        [
            "actions",
            "activeFocus",
            "activeProject",
            "activeRename",
            "activeScenes",
            "activeShow",
            "activeTimers",
            "allOutputs",
            "capturedOutputs",
            "categories",
            "connections",
            "currentOutputSettings",
            "customMessageCredits",
            "disabledServers",
            "effects",
            "focusMode",
            "lockedOverlays",
            "media",
            "outLocked",
            "outputDisplay",
            "outputSlideCache",
            "outputState",
            "outputs",
            "overlayTimers",
            "overlays",
            "playerVideos",
            "playingVideos",
            "projects",
            "scenes",
            "scriptureSettings",
            "serverData",
            "showsCache",
            "special",
            "stageShows",
            "styles",
            "syncedOutputs",
            "templates",
            "theme",
            "themes",
            "transitionData",
            "usageLog"
        ].map((id) => [id, writable({})])
    )
)
vi.mock("../../audio/audioAnalyser", () => ({}))
vi.mock("../../IPC/main", () => ({}))
vi.mock("../../utils/common", () => ({}))
vi.mock("../../utils/language", () => ({}))
vi.mock("../../utils/popup", () => ({}))
vi.mock("../../utils/request", () => ({}))
vi.mock("../../utils/stageTalk", () => ({}))
vi.mock("../../utils/startup", () => ({}))
vi.mock("../../utils/templates", () => ({}))
vi.mock("../actions/actions", () => ({}))
vi.mock("../bible/verseStyle", () => ({}))
vi.mock("../edit/scripts/textStyle", () => ({}))
vi.mock("../media/video/videoPlayer", () => ({}))
vi.mock("../output/clear", () => ({}))
vi.mock("../present/backgroundStyle", () => ({}))
vi.mock("../present/heldEdits", () => ({}))
vi.mock("./array", () => ({ keysToID: (a: any) => Object.entries(a).map(([id, value]: any) => ({ ...value, id })), sortByName: (a: any) => a }))
vi.mock("./media", () => ({}))
vi.mock("./rtmpDestinations", () => ({}))
vi.mock("./show", () => ({}))
vi.mock("./showActions", () => ({}))
vi.mock("./shows", () => ({}))
vi.mock("./style", () => ({}))
vi.mock("./templateBackground", () => ({}))

import * as stores from "../../stores"
import { editOut, isOutCleared, refreshOut } from "./output"

const { outputs } = stores as any

describe("editOut", () => {
    it("counts on its own, so nothing is drawn again", () => {
        outputs.set({ a: { out: { refresh: 3, slide: { id: "hymn" } } }, b: { out: { edited: 1 } }, c: {} })
        editOut(["a", "b", "removed"])
        expect(get(outputs)).toEqual({ a: { out: { refresh: 3, edited: 1, slide: { id: "hymn" } } }, b: { out: { edited: 2 } }, c: {} })
        refreshOut(["a"])
        expect((get(outputs) as any).a.out).toMatchObject({ refresh: 4, edited: 1 })
    })
    it("puts nothing on the screen", () => {
        const all: any = { a: { enabled: true, active: true, out: { refresh: 1, edited: 1, slide: null } } }
        expect(isOutCleared(null, all)).toBe(true)
        all.a.out.slide = { id: "hymn" }
        expect(isOutCleared(null, all)).toBe(false)
    })
})
