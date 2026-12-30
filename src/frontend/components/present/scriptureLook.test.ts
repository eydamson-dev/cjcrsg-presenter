import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ history: vi.fn(), toast: vi.fn(), access: {} as { [key: string]: string }, outputs: [] as any[], current: "scripture" }))
vi.mock("../../stores", () => Object.fromEntries(["activeProject", "activeShow", "categories", "drawerTabsData", "editingProjectTemplate", "projects", "projectTemplates", "scriptures", "scriptureSettings", "showsCache", "styles", "templates"].map((id) => [id, writable({})])))
vi.mock("../helpers/history", () => ({ history: mocks.history }))
vi.mock("../helpers/array", () => ({ clone: (a: any) => (a === undefined ? a : structuredClone(a)) }))
vi.mock("../helpers/media", () => ({ downloadOnlineMedia: vi.fn() }))
vi.mock("../helpers/output", () => ({ getAllNormalOutputs: () => mocks.outputs, getFirstActiveOutput: () => mocks.outputs[0] }))
vi.mock("../helpers/show", async () => {
    const { showsCache } = (await import("../../stores")) as any
    return { isSlideLocked: (showId: string, id: string) => !!(get(showsCache) as any)[showId].slides[id].locked }
})
vi.mock("../drawer/bible/scripture", () => ({ getScriptureTemplateId: () => mocks.current }))
vi.mock("../edit/scripts/textStyle", () => ({ getItemText: (item: any) => (item.lines || []).flatMap((line: any) => line.text.map((a: any) => a.value)).join("") }))
vi.mock("../library/moveItems", () => ({ loadAll: vi.fn() }))
vi.mock("../../utils/common", () => ({ newToast: mocks.toast, wait: () => Promise.resolve() }))
vi.mock("../../utils/profile", () => ({ getAccess: () => mocks.access }))
vi.mock("./textStyles", () => ({
    isTextItem: (item: any) => !!item?.lines && (item.type || "text") === "text",
    changeTextItem: (item: any, change: any) => ({ ...item, lines: item.lines.map((line: any) => ({ ...line, text: line.text.map((text: any) => ({ ...text, style: `${text.style} ${change.value}` })) })) })
}))
vi.mock("./textTools", () => ({
    changeItemWithTool: (item: any, change: any) => ({ ...item, lines: item.lines.map((line: any) => ({ ...line, text: line.text.map((text: any) => ({ ...text, style: `${change.key}: ${change.values.value}` })) })) })
}))

import * as stores from "../../stores"
import { changeScriptureText, getScriptureText, getTemplatePart, setScriptureTemplate } from "./scriptureLook"

const { activeProject, drawerTabsData, editingProjectTemplate, projects, scriptures, showsCache, styles, templates } = stores as any
const SIZE = { id: "style", key: "font-size", type: "number", value: 100, values: { value: "90px" } }
const box = (...texts: any[]) => ({ style: "", lines: [{ align: "", text: texts.map((text) => ({ style: "old", ...(typeof text === "string" ? { value: text } : text) })) }] })
const getStyles = (items: any[]) => items.map((item) => item.lines?.[0].text.map((text: any) => text.style).join())
const changes = () => mocks.history.mock.calls[0]?.[0].newData

const ONE = [box("{scripture_number} ", "{scripture_text}"), box("{scripture_reference}", "{scripture_name}"), { type: "media" }, box("Welcome")]
const THREE = [box("{scripture1_text}"), box("{scripture2_text}"), box("{scripture3_text}"), box("{scripture_reference}")]
const john = (more = {}) => ({
    reference: { type: "scripture" },
    settings: { template: "scripture" },
    slides: {
        a: { items: [box({ value: "2", customType: "disableTemplate" }, { value: "Lamp", sourceDynamicKey: "scripture1_text:0" }), box("Juan 3:2"), box("Welcome")], customDynamicValues: { scripture_reference: "Juan 3:2", scripture_name: "" } },
        b: { locked: true, items: [box({ value: "River", sourceDynamicKey: "scripture1_text:0" })] }
    },
    ...more
})

beforeEach(() => {
    vi.clearAllMocks()
    mocks.current = "scripture"
    delete mocks.access.global
    mocks.outputs = [{ style: "s" }]
    styles.set({ s: { template: "songs" } })
    templates.set({ scripture: { items: ONE }, scripture_3: { items: THREE }, plain: { items: [box("One"), box("Two")] }, songs: { items: [box("{scripture_text}")] } })
    editingProjectTemplate.set("")
    activeProject.set("p")
    projects.set({ p: { shows: [{ id: "john" }, { id: "locked" }] } })
    showsCache.set({ john: john(), locked: john({ locked: true }) })
    scriptures.set({ three: { collection: { versions: ["a", "b", "c"] } } })
    drawerTabsData.set({})
})

describe("the text of all scripture", () => {
    it("changes the verses of every Bible, without their numbers, in one step", async () => {
        expect(await changeScriptureText("verse", SIZE)).toBe(true)
        expect(mocks.history).toHaveBeenCalledTimes(1)
        expect(getStyles(changes().items.scripture)).toEqual(["old,font-size: 90px", "old,old", undefined, "old"])
        expect(getStyles(changes().items.scripture_3)).toEqual(["font-size: 90px", "font-size: 90px", "font-size: 90px", "old"])
        expect(Object.keys(changes().shows)).toEqual(["john"])
        const { slides, settings } = changes().shows.john
        expect([getStyles(slides.a.items), getStyles(slides.b.items), settings]).toEqual([["old,font-size: 90px", "old", "old"], ["old"], { template: "scripture" }])
    })
    it("makes each press of a text button its own step, and keeps the size of the numbers", async () => {
        await changeScriptureText("verse", { key: "font-size", value: 10, relative: true })
        expect(getStyles(changes().items.scripture)).toEqual(["old,old 10", "old,old", undefined, "old"])
        expect(mocks.history.mock.calls[0][0].location).toEqual({ page: "none" })
    })
    it("changes only the references", async () => {
        await changeScriptureText("reference", SIZE)
        expect(getStyles(changes().items.scripture)).toEqual(["old,old", "font-size: 90px,font-size: 90px", undefined, "old"])
        expect(getStyles(changes().items.scripture_3)).toEqual(["old", "old", "old", "font-size: 90px"])
        expect(getStyles(changes().shows.john.slides.a.items)).toEqual(["old,old", "font-size: 90px", "old"])
    })
    it("finds the parts of a template that is not made for scripture", () => {
        const { items } = (get(templates) as any).plain
        expect(items.map((item: any) => getTemplatePart(item, items))).toEqual(["verse", "reference"])
        expect(getScriptureText("reference")).toBe(ONE[1])
    })
    it("leaves a template that songs use too, and says so", async () => {
        mocks.current = "songs"
        showsCache.set({})
        expect(await changeScriptureText("verse", SIZE)).toBe(true)
        expect(mocks.history).not.toHaveBeenCalled()
        expect(mocks.toast).toHaveBeenCalledWith("toast.text_shared_template")
    })
    it("changes nothing for a profile that may only read", async () => {
        mocks.access.global = "read"
        expect(await changeScriptureText("verse", SIZE)).toBe(false)
        expect(mocks.history).not.toHaveBeenCalled()
    })
})

describe("the template of all scripture", () => {
    it("is also given to the scripture in the service that is not locked", async () => {
        expect(await setScriptureTemplate("plain")).toBe("")
        expect(changes()).toEqual({ templates: {}, shows: {}, scriptureTemplate: "plain", showIds: ["john"] })
    })
    it("says why it is not chosen", async () => {
        expect(await setScriptureTemplate("scripture_3")).toBe("count")
        drawerTabsData.set({ scripture: { activeSubTab: "three" } })
        expect(await setScriptureTemplate("scripture")).toBe("count")
        expect(await setScriptureTemplate("missing")).toBe("locked")

        styles.set({ s: { templateScripture: "plain" } })
        expect(await setScriptureTemplate("plain")).toBe("output")
        expect(mocks.history).not.toHaveBeenCalled()

        mocks.outputs = [{ style: "s" }, { style: "s" }]
        expect(await setScriptureTemplate("scripture_3")).toBe("")
    })
})
