import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ ask: vi.fn(), toast: vi.fn(), saved: {} as any, loads: vi.fn(), saves: vi.fn(), isMain: true, stores: {} as any }))
// the same ones after a restart
Object.assign(mocks.stores, Object.fromEntries(["activePopup", "ai", "saved", "projects", "projectTemplates", "scriptures", "service"].map((id) => [id, writable({})])))
vi.mock("../../../stores", () => mocks.stores)
vi.mock("../../../utils/common", () => ({ isMainWindow: () => mocks.isMain, newToast: mocks.toast }))
vi.mock("../../../utils/language", () => ({ translateText: (id: string) => (id === "bible.without_service" ? "Without a service" : "Unnamed") }))
vi.mock("../../service/openService", () => ({ openService: mocks.stores.service }))
vi.mock("../bibles", () => ({ getShortName: () => "KJV" }))
vi.mock("../openBible", () => ({ openBibleId: writable("kjv") }))
vi.mock("../../../IPC/main", () => ({ requestMain: mocks.loads, sendMain: mocks.saves }))
vi.mock("./askBible", () => {
    class AskError extends Error {
        constructor(readonly reason: string) {
            super(reason)
        }
    }
    return { askBible: mocks.ask, AskError }
})

const place = (book: string, chapter: number, from: number, to = from) => ({ book, chapter, from, to, key: from, note: "To seek and to save", source: "" as const, part: 0 })
const answer = { text: "That is Zacchaeus.", places: [place("Luke", 19, 1, 10)] }

let chat: typeof import("./bibleChats")
let AskError: any
async function restart() {
    vi.resetModules()
    chat = await import("./bibleChats")
    AskError = (await import("./askBible")).AskError
}

const open = (id: string | null) => mocks.stores.service.set(id ? { id } : null)
const messages = (id = "a.1") => get(chat.bibleChats)[id]?.messages || []
const texts = (id?: string) => messages(id).map((a) => a.text)
const idle = () => vi.waitFor(() => expect(get(chat.waitingChats)).toEqual([]))
async function ask(text: string, kind?: "notes" | "songs") {
    expect(chat.sendQuestion(text, kind)).toBe(true)
    await idle()
}
function askLater() {
    let finish: (value?: any) => void = () => {}
    mocks.ask.mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve(answer))))
    return () => finish()
}

beforeEach(async () => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.isMain = true
    mocks.ask.mockReset().mockResolvedValue(answer)
    mocks.loads.mockReset().mockImplementation(async () => structuredClone(mocks.saved))
    mocks.saves.mockImplementation((_id: string, { value }: any) => (mocks.saved = structuredClone(value)))
    mocks.stores.ai.set({ llm: { provider: "custom", model: "pretend" } })
    mocks.stores.scriptures.set({ kjv: { name: "King James Version" } })
    mocks.stores.projects.set({ "a.1": { name: "Sunday service" }, b: { name: "Christmas Eve" } })
    open("a.1")
    // the chats of the test before also follow the names
    mocks.saved = {}
    await restart()
    vi.mocked(mocks.saves).mockClear()
})

describe("asking", () => {
    it("adds the question and the answer to the chat of the open service, and saves only the places", async () => {
        await ask("  the short man ")
        expect(messages()).toMatchObject([
            { role: "user", text: "the short man" },
            { role: "assistant", ...answer }
        ])
        expect(get(chat.bibleChats)["a.1"].name).toBe("Sunday service")
        expect(mocks.saves).toHaveBeenLastCalledWith("SET_STORE_VALUE", { file: "BIBLE_CHATS", key: "chats", value: get(chat.bibleChats) })
    })

    it("sends the earlier messages, with the answers as short JSON", async () => {
        await ask("the short man")
        await ask("only the most important part")
        const [sent, options] = mocks.ask.mock.calls[1]
        expect(sent).toEqual([
            { role: "user", content: "the short man" },
            { role: "assistant", content: '{"text":"That is Zacchaeus.","places":[{"book":"Luke","chapter":19,"from":1,"to":10}]}' },
            { role: "user", content: "only the most important part" }
        ])
        expect(options.sessionId).toBe(mocks.ask.mock.calls[0][1].sessionId)
        expect(options.sessionId).not.toContain("a.1")
    })

    it("sends at most 20 messages", () => {
        const many = Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, role: "user" as const, text: `${i}`, time: 0 }))
        expect(chat.getHistory(many).map((a) => a.content)).toEqual(many.slice(10).map((a) => a.text))
    })

    it("has one chat without a service", async () => {
        open(null)
        await ask("who was Barnabas")
        expect(texts("none")).toHaveLength(2)
    })

    it("takes no second question while it waits, but another chat does", async () => {
        const finish = askLater()
        chat.sendQuestion("one")
        expect(chat.sendQuestion("two")).toBe(false)
        open("b")
        expect(chat.sendQuestion("three")).toBe(true)
        await vi.waitFor(() => expect(get(chat.waitingChats)).toEqual(["a.1"]))
        finish()
        await idle()
        expect(texts()).toEqual(["one", answer.text])
    })

    it("adds a late answer to the chat that asked", async () => {
        const finish = askLater()
        chat.sendQuestion("one")
        await vi.waitFor(() => expect(mocks.ask).toHaveBeenCalled())
        open("b")
        finish()
        await idle()
        expect(texts()).toEqual(["one", answer.text])
        expect(texts("b")).toEqual([])
    })

    it("refuses text that is too long, and does nothing without an AI or a question", () => {
        expect(chat.sendQuestion("a".repeat(30001), "notes")).toBe(false)
        expect(mocks.toast).toHaveBeenCalledWith("bible.notes_too_long")
        expect(chat.sendQuestion("  ")).toBe(false)
        mocks.stores.ai.set({ llm: { provider: "none" } })
        expect(chat.sendQuestion("one")).toBe(false)
        expect(messages()).toEqual([])
    })

    it("marks the notes as something to look through", async () => {
        await ask("1. The father runs", "notes")
        expect(mocks.ask.mock.calls[0][0][0].content).toContain("<notes>\n1. The father runs\n</notes>")
        expect(mocks.ask.mock.calls[0][1].kind).toBe("notes")
        expect(messages().map((a) => a.kind)).toEqual(["notes", "notes"])
    })
})

describe("opening", () => {
    it("wants the cursor, and only asks to connect an AI when there is none", () => {
        mocks.stores.activePopup.set(null)
        chat.openChat()
        expect([get(chat.isChatOpen), get(chat.chatFieldWanted), get(mocks.stores.activePopup)]).toEqual([true, true, null])

        mocks.stores.ai.set({ llm: { provider: "none" } })
        chat.openChat()
        expect(get(mocks.stores.activePopup)).toBe("connect_ai")
    })
})

describe("after an error", () => {
    it("asks the same question again, without a second one", async () => {
        mocks.ask.mockRejectedValueOnce(new AskError("busy"))
        await ask("one", "songs")
        expect(messages()).toMatchObject([{ text: "one", error: "busy" }])

        expect(chat.retry()).toBe(true)
        expect(messages()[0].error).toBeUndefined()
        expect(chat.retry()).toBe(false)
        await idle()
        expect(texts()).toEqual(["one", answer.text])
        expect(mocks.ask.mock.calls[1]).toEqual(mocks.ask.mock.calls[0])
        expect(chat.retry()).toBe(false)
    })

    it("does not send a question without an answer with the next one", async () => {
        mocks.ask.mockRejectedValueOnce(new Error("something else"))
        await ask("one")
        expect(messages()[0].error).toBe("other")
        await ask("two")
        expect(mocks.ask.mock.calls[1][0]).toEqual([{ role: "user", content: "two" }])
    })
})

describe("the model of a question", () => {
    const pickle = { provider: "opencode", model: "big-pickle", listed: { id: "big-pickle", name: "Big Pickle", free: true } }

    it("is kept with its error, and trying again asks the one that is chosen now", async () => {
        mocks.stores.ai.set({ llm: pickle })
        mocks.ask.mockRejectedValueOnce(new AskError("limit"))
        await ask("the short man")
        expect(messages()[0]).toMatchObject({ error: "limit", model: "Big Pickle", free: true })

        mocks.stores.ai.set({ llm: { provider: "opencode", model: "kimi-k3" } })
        mocks.ask.mockRejectedValueOnce(new AskError("busy"))
        chat.retry()
        await idle()
        expect(messages()[0]).toMatchObject({ error: "busy", model: "Kimi K3" })
        expect(messages()[0].free).toBeUndefined()
    })

    it("is the one that was asked, when another is chosen before the answer", async () => {
        mocks.stores.ai.set({ llm: pickle })
        let fail: () => void = () => {}
        mocks.ask.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = () => reject(new AskError("busy")))))
        chat.sendQuestion("the short man")
        await vi.waitFor(() => expect(mocks.ask).toHaveBeenCalled())
        mocks.stores.ai.set({ llm: { provider: "opencode", model: "kimi-k3" } })
        fail()
        await idle()
        expect(messages()[0].model).toBe("Big Pickle")
    })

    it("is not in an old saved chat, which still opens", async () => {
        mocks.saved = { "a.1": { id: "a.1", name: "", session: "s", modified: 1, messages: [{ id: "1", role: "user", text: "one", error: "busy", time: 1 }] } }
        await chat.loadChats()
        expect(messages()).toEqual([{ id: "1", role: "user", text: "one", error: "busy", time: 1 }])
    })
})

describe("the list of models", () => {
    const llm = { provider: "opencode", model: "kimi-k3", address: "http://old", plan: "go" as const }

    it("is read once, and again when it could not be", async () => {
        const list = [{ id: "kimi-k3", name: "Kimi K3" }]
        mocks.loads.mockResolvedValueOnce([])
        expect(await chat.readModels(llm)).toEqual([])
        mocks.loads.mockResolvedValueOnce(list)
        expect(await chat.readModels(llm)).toEqual(list)
        expect(await chat.readModels(llm)).toEqual(list)
        expect(mocks.loads.mock.calls).toEqual([
            ["AI_LIST_MODELS", { providerId: "opencode", address: undefined, plan: "go" }],
            ["AI_LIST_MODELS", { providerId: "opencode", address: undefined, plan: "go" }]
        ])
    })

    const old = [{ id: "kimi-k3", name: "Kimi K3" }]
    const fresh = [{ id: "glm", name: "GLM" }]
    const keptList = () => get<any>(mocks.stores.ai).llm.kept
    async function startWithKept(key = "opencode  go") {
        mocks.stores.ai.set({ llm: { ...llm, kept: { key, models: old } } })
        mocks.stores.saved.set(true)
        await restart()
        mocks.loads.mockReset()
    }

    it("gives the kept list at once and reads the new one once, keeping what was chosen meanwhile", async () => {
        await startWithKept()
        let answerList: (list: any) => void = () => {}
        mocks.loads.mockImplementationOnce(() => new Promise((resolve) => (answerList = resolve)))
        expect(await chat.readModels(llm)).toEqual(old)

        mocks.stores.ai.update((a: any) => ({ llm: { ...a.llm, model: "glm" } }))
        answerList(fresh)
        await vi.waitFor(() => expect(keptList()).toEqual({ key: "opencode  go", models: fresh }))
        expect(await chat.readModels(llm)).toEqual(fresh)
        expect(mocks.loads).toHaveBeenCalledTimes(1)
        expect(mocks.saved.llm).toMatchObject({ model: "glm", kept: { models: fresh } })
        expect(get(mocks.stores.saved)).toBe(true)
    })

    it("keeps the kept list when the new one can not be read", async () => {
        await startWithKept()
        mocks.loads.mockResolvedValueOnce([])
        expect(await chat.readModels(llm)).toEqual(old)
        expect(await chat.readModels(llm)).toEqual(old)
        expect(keptList().models).toEqual(old)
        expect(mocks.saves).not.toHaveBeenCalled()
    })

    it("does not use the list of another connection", async () => {
        await startWithKept("ollama  ")
        mocks.loads.mockResolvedValueOnce(fresh)
        expect(await chat.readModels(llm)).toEqual(fresh)
    })

    it("forgets the list after a changed connection, also an answer still on its way", async () => {
        await startWithKept()
        let answerList: (list: any) => void = () => {}
        mocks.loads.mockImplementationOnce(() => new Promise((resolve) => (answerList = resolve)))
        await chat.readModels(llm)

        chat.forgetModels()
        answerList(fresh)
        await Promise.resolve()
        expect(keptList()).toBeUndefined()
        expect(get(chat.modelLists)).toEqual({})
    })
})

describe("saving", () => {
    it("has the chats again after a restart, with the same session", async () => {
        await ask("the short man")
        await restart()
        expect(get(chat.bibleChats)).toEqual({})
        chat.isChatOpen.set(true)
        await vi.waitFor(() => expect(texts()).toHaveLength(2))
        await ask("only the most important part")
        expect(mocks.ask.mock.calls[1][0]).toHaveLength(3)
        expect(mocks.ask.mock.calls[1][1].sessionId).toBe(mocks.ask.mock.calls[0][1].sessionId)
        expect(mocks.loads).toHaveBeenCalledTimes(2)
    })

    it("keeps the old messages when something is asked before they are read", async () => {
        await ask("one")
        await restart()
        await ask("two")
        expect(texts()).toEqual(["one", answer.text, "two", answer.text])
        expect(mocks.ask.mock.calls[1][0]).toHaveLength(3)
        expect(mocks.saved["a.1"].messages).toHaveLength(4)
    })

    it("can ask again what had no answer when the app was closed", async () => {
        mocks.saved = { "a.1": { id: "a.1", name: "", messages: [{ id: "1", role: "user", text: "one", time: 1 }] }, broken: null }
        await chat.loadChats()
        expect(Object.keys(get(chat.bibleChats))).toEqual(["a.1"])
        expect(chat.retry()).toBe(true)
        await idle()
        expect(texts()).toEqual(["one", answer.text])
    })

    it("does not write over chats that could not be read", async () => {
        mocks.saved = { b: { id: "b", name: "Christmas Eve", session: "s", modified: 1, messages: [] } }
        mocks.loads.mockResolvedValueOnce(undefined)
        await ask("one")
        expect(mocks.saves).not.toHaveBeenCalled()

        await ask("two")
        expect(Object.keys(mocks.saved).sort()).toEqual(["a.1", "b"])
        expect(texts()).toEqual(["one", answer.text, "two", answer.text])
    })

    it("is only done by the main window", async () => {
        mocks.isMain = false
        await chat.loadChats()
        expect(chat.sendQuestion("one")).toBe(false)
        expect(mocks.loads).not.toHaveBeenCalled()
        expect(mocks.saves).not.toHaveBeenCalled()
    })

    it("follows the name of the service, and keeps it when the service is deleted", async () => {
        await ask("one")
        mocks.stores.projects.set({ "a.1": { name: "Dec 27" } })
        expect(mocks.saved["a.1"].name).toBe("Dec 27")
        mocks.stores.projects.set({})
        expect(chat.getChatName("a.1")).toBe("Dec 27")
    })
})

describe("the list", () => {
    const names = (list: { name: string }[]) => list.map((a) => a.name)

    it("opens another chat until the service changes", () => {
        chat.openChatId.set("b")
        mocks.stores.service.set({ id: "a.1", name: "Renamed" })
        expect(get(chat.openChatId)).toBe("b")
        open("c")
        expect(get(chat.openChatId)).toBe("c")
        open("a.1")
        expect(get(chat.openChatId)).toBe("a.1")
    })

    it("has the open service, then the other ones with the newest first", async () => {
        const saved = (id: string, name: string, modified: number, text: string) => ({ id, name, session: id, modified, messages: [{ id, role: "user", text, error: "other", time: modified }] })
        mocks.saved = { none: saved("none", "", 1, "who was Barnabas"), b: saved("b", "", 3, "the shepherds\nand the angels"), old: saved("old", "Niñez", 2, "a brave boy") }
        await chat.loadChats()

        const { current, others } = chat.getChatList()
        expect(current).toEqual([{ id: "a.1", name: "Sunday service", modified: 0, preview: "" }])
        expect(names(others)).toEqual(["Christmas Eve", "Niñez", "Without a service"])
        expect(others[0].preview).toBe("the shepherds and the angels")

        expect(names(chat.getChatList("ANGELS").others)).toEqual(["Christmas Eve"])
        expect(names(chat.getChatList("ninez brave").others)).toEqual(["Niñez"])
        expect(names(chat.getChatList("without").others)).toEqual(["Without a service"])
        expect(chat.getChatList("sunday").current).toHaveLength(1)
        expect(chat.getChatList("xyz")).toEqual({ current: [], others: [] })
    })

    it("also finds the words of an answer", async () => {
        await ask("the short man")
        open("b")
        expect(names(chat.getChatList("zacchaeus").others)).toEqual(["Sunday service"])
    })
})
