import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
// @ts-ignore - a plain script without types
import { startPretendAi } from "../../../../config/testing/pretendAi.mjs"
import { aiGetModelStatus } from "../setup/status"
import { getAiKey, hasAiKey } from "../setup/aiKeys"
import { connectAi, getModels } from "./connectAi"
import { completeLLM } from "./llmProviders"
import { normalizeAddress } from "./providers/openaiCompatible"

const h = vi.hoisted(() => ({ secrets: {} as any, canEncrypt: true, backend: "gnome_libsecret" }))

vi.mock("electron", () => ({
    app: { getVersion: () => "1.2.3" },
    safeStorage: {
        isEncryptionAvailable: () => h.canEncrypt,
        getSelectedStorageBackend: () => h.backend,
        encryptString: (text: string) => Buffer.from("locked:" + text),
        decryptString: (data: Buffer) => {
            if (!data.toString().startsWith("locked:")) throw new Error("can not decrypt")
            return data.toString().slice(7)
        }
    }
}))
vi.mock("../../data/store", () => ({
    _store: {},
    getStoreValue: () => h.secrets,
    setStoreValue: (data: any) => (h.secrets = data.value)
}))
vi.mock("../setup/LocalModelManager", () => ({ LocalModelManager: {} }))
vi.mock("../../utils/requests", () => ({
    // the part of the real one that matters here
    fetchRequest: async (url: string, options: any = {}) => {
        const res = await fetch(url, { method: options.method || (options.body ? "POST" : "GET"), headers: options.headers, body: options.body ? JSON.stringify(options.body) : undefined })
        const text = await res.text()
        let data: any = text
        try {
            data = JSON.parse(text)
        } catch {}
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { response: { status: res.status, data } })
        return { status: res.status, data }
    }
}))

const KEY = "sk-secret-123"
const reply = (status: number, data: any) => new Response(typeof data === "string" ? data : JSON.stringify(data), { status })
const answer = (content: string, extra: any = {}) => reply(200, { choices: [{ message: { content, ...extra }, finish_reason: "stop" }] })
const failure = (status: number, message = "", type?: string) => reply(status, { error: { message, type } })
const offline = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(code), { code }) })

let calls: { url: string; headers: any; body: any }[] = []
function pretendFetch(...replies: (Response | Error | ((url: string) => Response))[]) {
    calls = []
    vi.stubGlobal("fetch", async (url: string, init: any) => {
        calls.push({ url, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined })
        const next = replies.length > 1 ? replies.shift()! : replies[0]
        if (next instanceof Error) throw next
        return typeof next === "function" ? next(url) : next.clone()
    })
}

const saved = () => h.secrets.aiProviders || {}

beforeEach(() => {
    h.secrets = {}
    h.canEncrypt = true
    h.backend = "gnome_libsecret"
})
afterEach(() => vi.unstubAllGlobals())

describe("the address of another AI", () => {
    it("is cleaned up", () => {
        expect(normalizeAddress("  api.example.com/v1/ ")).toBe("https://api.example.com/v1")
        expect(normalizeAddress("https://api.example.com/v1/chat/completions/")).toBe("https://api.example.com/v1")
        expect(normalizeAddress("http://127.0.0.1:43117/v1")).toBe("http://127.0.0.1:43117/v1")
    })

    it("allows http only nearby", () => {
        for (const host of ["localhost", "127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.9.9", "192.168.1.20", "studio.local"]) expect(normalizeAddress(`http://${host}/v1`)).toBe(`http://${host}/v1`)
        for (const address of ["http://example.com", "http://172.32.0.1", "http://10.example.com", "ftp://localhost", "", "not an address"]) expect(() => normalizeAddress(address)).toThrow("address")
    })
})

describe("OpenCode", () => {
    it("uses Go when the key has it", async () => {
        pretendFetch(answer('{"ok": true}'))
        expect(await connectAi({ providerId: "opencode", key: KEY })).toEqual({ ok: true, plan: "go" })
        expect(calls).toHaveLength(1)
        expect(calls[0].url).toBe("https://opencode.ai/inference/go/openai/v1/chat/completions")
        expect(calls[0].headers).toMatchObject({ Authorization: `Bearer ${KEY}`, "user-agent": "CJCRSG-Presenter/1.2.3" })
        expect(calls[0].headers["x-opencode-session"]).toBeTruthy()
        expect(calls[0].body).toMatchObject({ model: "deepseek-v4.1-flash-fast", max_tokens: 8192, response_format: { type: "json_object" } })
        expect(calls[0].body.messages[0].content).toContain("Answer only with JSON like this:")
    })

    it("tries Zen after Go has no plan for the key", async () => {
        pretendFetch(failure(403, "No subscription", "EntitlementError"), answer('{"ok": true}'))
        expect(await connectAi({ providerId: "opencode", key: KEY })).toEqual({ ok: true, plan: "zen" })
        expect(calls[1].url).toBe("https://opencode.ai/inference/openai/v1/chat/completions")
    })

    it("does not try Zen after a wrong key", async () => {
        pretendFetch(failure(401))
        expect(await connectAi({ providerId: "opencode", key: KEY })).toEqual({ ok: false, reason: "key" })
        expect(calls).toHaveLength(1)
    })

    it("says so when there is no plan at all", async () => {
        pretendFetch(failure(403, "", "EntitlementError"), failure(403))
        expect(await connectAi({ providerId: "opencode", key: KEY })).toEqual({ ok: false, reason: "plan" })
        expect(saved()).toEqual({})
    })

    it("never changes from Go to Zen while asking", async () => {
        h.secrets = { aiProviders: { opencode: KEY } }
        pretendFetch(failure(403, "No subscription", "EntitlementError"))
        const result = await completeLLM({ providerId: "opencode", model: "", plan: "go", options: { prompt: "a", sessionId: "chat-1" } })
        expect(result.code).toBe("plan")
        expect(calls).toHaveLength(1)
        expect(calls[0].headers["x-opencode-session"]).toBe("chat-1")
    })

    it("has readable names, the start model first", async () => {
        pretendFetch(reply(200, { data: [{ id: "kimi-k3" }, { id: "deepseek-v4.1-flash-fast" }] }))
        expect(await getModels({ providerId: "opencode", key: KEY })).toEqual([
            { id: "deepseek-v4.1-flash-fast", name: "DeepSeek V4.1 Flash Fast", recommended: true, suggested: true },
            { id: "kimi-k3", name: "Kimi K3" }
        ])
        expect(calls[0].url).toBe("https://opencode.ai/inference/go/v1/models")
    })
})

describe("the models of OpenCode", () => {
    const GO = "https://opencode.ai/inference/go/v1/models"
    const ZEN = "https://opencode.ai/inference/v1/models"
    const model = (id: string, name: string, effort?: string[], price = 1, extra: any = {}) => ({ id, name, type: "chat", capabilities: { reasoning: { supported: true, effort } }, cost: { text: { input: { price }, output: { price } } }, ...extra })

    const goList = [
        model("two-ways", "Two Ways", ["none", "high"], 1, { go: { featured: true, training: false } }),
        model("only-max", "Only Max", ["max"]),
        model("high-first", "High First", ["high", "max"]),
        model("no-high", "No High 4000", ["low", "xhigh"]),
        model("deepseek-v4.1-flash-fast", "DeepSeek V4.1 Flash 1214 Fast", ["low", "high", "max"], 1, { go: { featured: false } }),
        model("free-go", "Learner Free", undefined, 0, { go: { training: true } }),
        model("judge", "Judge", undefined, 1, { type: "decision" }),
        { id: "no-type" }
    ]
    const zenList = [model("free-zen", "Gift 0102 Free", ["low", "high"], 0), model("free-go", "Learner Free", undefined, 0), model("paid-zen", "Paid"), model("free-judge", "Judge Free", undefined, 0, { type: "decision" }), { id: "no-price", type: "chat" }]
    const lists = (zen: Response) => (url: string) => (url === GO ? reply(200, { data: goList }) : zen)

    it("are the ones that can chat, with what the list says about them", async () => {
        pretendFetch(lists(reply(200, { data: zenList })))
        expect(await getModels({ providerId: "opencode", key: KEY })).toEqual([
            { id: "deepseek-v4.1-flash-fast", name: "DeepSeek V4.1 Flash Fast", recommended: true, suggested: true, effort: { fast: "low", long: "high" } },
            { id: "two-ways", name: "Two Ways", suggested: true, effort: { fast: "none", long: "high" } },
            { id: "only-max", name: "Only Max", effort: { fast: "max" } },
            { id: "high-first", name: "High First", effort: { fast: "high", long: "max" } },
            { id: "no-high", name: "No High 4000", effort: { fast: "low" } },
            { id: "free-go", name: "Learner", free: true, training: true },
            { id: "no-type", name: "No Type" },
            { id: "free-zen", name: "Gift", free: true, effort: { fast: "low", long: "high" }, plan: "zen" }
        ])
        expect(calls.map((a) => a.url)).toEqual([GO, ZEN])
    })

    it("are still there when the list of Zen can not be read", async () => {
        pretendFetch(lists(failure(500)))
        expect(await getModels({ providerId: "opencode", key: KEY, plan: "go" })).toHaveLength(7)
    })

    it("are only the ones of Zen for a key of Zen", async () => {
        pretendFetch(lists(reply(200, { data: zenList })))
        const models = await getModels({ providerId: "opencode", key: KEY, plan: "zen" })
        expect(models.map((a) => a.id)).toEqual(["free-zen", "free-go", "paid-zen", "no-price"])
        expect(models.some((a) => a.plan)).toBe(false)
        expect(calls.map((a) => a.url)).toEqual([ZEN])
    })
})

describe("how much OpenCode thinks", () => {
    const ask = (data: any = {}) => completeLLM({ providerId: "opencode", model: "a", plan: "go", options: { prompt: "a" }, ...data })
    beforeEach(() => (h.secrets = { aiProviders: { opencode: KEY, openai: KEY } }))

    it("is sent when it is known", async () => {
        pretendFetch(answer("b"))
        await ask({ effort: "low" })
        await ask()
        expect(calls[0].body.reasoning_effort).toBe("low")
        expect("reasoning_effort" in calls[1].body).toBe(false)
    })

    it("is left out in a second try when the server refuses it", async () => {
        pretendFetch(failure(400, "reasoning_effort is not supported"), answer("b"))
        expect(await ask({ effort: "none" })).toEqual({ text: "b" })
        expect(calls.map((a) => a.body.reasoning_effort)).toEqual(["none", undefined])

        pretendFetch(failure(400, "Wrong"))
        expect((await ask({ effort: "none" })).code).toBe("other")
        expect(calls).toHaveLength(2)

        pretendFetch(failure(429))
        expect((await ask({ effort: "none" })).code).toBe("busy")
        expect((await ask()).code).toBe("busy")
        expect(calls).toHaveLength(2)
    })

    it("is never sent to another AI", async () => {
        pretendFetch(answer("b"))
        for (const providerId of ["openai", "ollama", "custom"]) await ask({ providerId, address: "https://api.example.com/v1", effort: "low" })
        expect(calls).toHaveLength(3)
        expect(calls.some((a) => "reasoning_effort" in a.body)).toBe(false)
    })
})

describe("a free model of Zen", () => {
    const GO = "https://opencode.ai/inference/go/openai/v1/chat/completions"
    const ZEN = "https://opencode.ai/inference/openai/v1/chat/completions"
    const connect = () => connectAi({ providerId: "opencode", key: KEY, model: "free-zen", modelPlan: "zen", effort: "low" })

    it("is asked at Zen, and the key keeps its Go plan", async () => {
        pretendFetch(answer('{"ok": true}'))
        expect(await connect()).toEqual({ ok: true, plan: "go" })
        expect(calls.map((a) => [a.url, a.body.model, a.body.reasoning_effort])).toEqual([
            [GO, "deepseek-v4.1-flash-fast", undefined],
            [ZEN, "free-zen", "low"]
        ])

        await completeLLM({ providerId: "opencode", model: "free-zen", plan: "zen", options: { prompt: "a" } })
        expect(calls[2].url).toBe(ZEN)
    })

    it("works with a key of Zen", async () => {
        pretendFetch(failure(403, "", "EntitlementError"), answer('{"ok": true}'))
        expect(await connect()).toEqual({ ok: true, plan: "zen" })
        expect(calls.map((a) => a.url)).toEqual([GO, ZEN])
    })

    it("is not asked with a wrong key", async () => {
        pretendFetch(failure(401))
        expect(await connect()).toEqual({ ok: false, reason: "key" })
        expect(calls).toHaveLength(1)
    })

    it("says when it reached its limit, or does not work", async () => {
        pretendFetch(answer('{"ok": true}'), failure(429, "", "FreeUsageLimitError"))
        expect(await connect()).toEqual({ ok: false, reason: "limit" })
        pretendFetch(answer('{"ok": true}'), failure(401))
        expect(await connect()).toEqual({ ok: false, reason: "model" })
        // the limit of Go is not the one of Zen
        pretendFetch(failure(429, "", "GoUsageLimitError"), answer('{"ok": true}'))
        expect(await connect()).toEqual({ ok: true, plan: "go" })
    })
})

describe("why it did not work", () => {
    const cases: [string, Parameters<typeof connectAi>[0]["providerId"], Response | Error][] = [
        ["key", "anthropic", failure(401, "invalid x-api-key")],
        ["key", "openai", failure(403)],
        ["key", "google", failure(400, "API key not valid. Please pass a valid API key.")],
        ["model", "openai", failure(404)],
        ["model", "anthropic", failure(400, "model: nothing-here is not supported")],
        ["model", "ollama", failure(404, 'model "nothing-here" not found')],
        ["model", "custom", failure(404, "The model does not exist")],
        ["limit", "opencode", failure(429, "Free usage exceeded", "FreeUsageLimitError")],
        ["limit", "opencode", failure(401, "", "FreeUsageLimitError")],
        ["limit", "opencode", failure(403, "", "GoUsageLimitError")],
        ["model", "opencode", failure(401, "", "ModelError")],
        ["busy", "opencode", failure(429, "", "RateLimitError")],
        ["busy", "openai", failure(429)],
        ["busy", "anthropic", failure(529)],
        ["address", "custom", reply(404, "404 page not found")],
        ["address", "custom", reply(200, "<html></html>")],
        ["address", "custom", offline("ECONNREFUSED")],
        ["address", "custom", offline("ENOTFOUND")],
        ["address", "ollama", offline("ECONNREFUSED")],
        ["internet", "custom", offline("EAI_AGAIN")],
        ["internet", "anthropic", offline("ENOTFOUND")],
        ["time", "openai", new DOMException("The operation timed out", "TimeoutError")],
        ["other", "openai", failure(500)],
        ["other", "openai", answer("")]
    ]

    it.each(cases)("%s (%s)", async (reason, providerId, response) => {
        pretendFetch(response)
        expect(await connectAi({ providerId, key: KEY, address: "https://api.example.com/v1", model: "nothing-here" })).toEqual({ ok: false, reason })
        expect(saved()).toEqual({})
    })

    it("refuses a key that can not be sent, without asking", async () => {
        pretendFetch(answer("{}"))
        expect(await connectAi({ providerId: "openai", key: "sk-one\nsk-two" })).toEqual({ ok: false, reason: "key" })
        expect(calls).toHaveLength(0)
    })
})

describe("the key", () => {
    it("is saved encrypted", async () => {
        pretendFetch(answer('{"ok": true}'))
        await connectAi({ providerId: "opencode", key: `  ${KEY} ` })
        expect(saved().opencode).toEqual({ encrypted: Buffer.from("locked:" + KEY).toString("base64") })
        expect(getAiKey("opencode")).toBe(KEY)
    })

    it("is saved as text without a key store", async () => {
        h.backend = "basic_text"
        const platform = process.platform
        Object.defineProperty(process, "platform", { value: "linux" })
        pretendFetch(answer('{"ok": true}'))
        await connectAi({ providerId: "opencode", key: KEY })
        Object.defineProperty(process, "platform", { value: platform })
        expect(saved().opencode).toBe(KEY)
    })

    it("from before is encrypted when it is read", () => {
        h.secrets = { aiProviders: { openai: KEY }, canvaClientId: "kept" }
        expect(getAiKey("openai")).toBe(KEY)
        expect(saved().openai.encrypted).toBeTruthy()
        expect(h.secrets.canvaClientId).toBe("kept")
        expect(getAiKey("openai")).toBe(KEY)
    })

    it("counts as missing when it can not be decrypted", () => {
        h.secrets = { aiProviders: { openai: { encrypted: "broken" } } }
        expect(getAiKey("openai")).toBe("")
        expect(hasAiKey("openai")).toBe(false)
    })

    it("is used again for an empty field", async () => {
        h.secrets = { aiProviders: { openai: KEY } }
        pretendFetch(answer('{"ok": true}'))
        expect(await connectAi({ providerId: "openai", key: "" })).toEqual({ ok: true })
        expect(calls[0].headers.Authorization).toBe(`Bearer ${KEY}`)
    })

    it("of another AI never goes to another address", async () => {
        pretendFetch(answer('{"ok": true}'))
        await connectAi({ providerId: "custom", key: KEY, address: "one.example.com/v1" })
        expect(getAiKey("custom", "https://one.example.com/v1")).toBe(KEY)

        pretendFetch(failure(401))
        await getModels({ providerId: "custom", address: "two.example.com/v1" })
        expect(calls[0].headers.Authorization).toBeUndefined()
        await completeLLM({ providerId: "custom", model: "a", address: "two.example.com/v1", options: { prompt: "a" } })
        expect(calls[1].headers.Authorization).toBeUndefined()
        expect(await connectAi({ providerId: "custom", address: "two.example.com/v1" })).toEqual({ ok: false, reason: "key" })
        expect(calls[2].headers.Authorization).toBeUndefined()
        expect(getAiKey("custom", "https://one.example.com/v1")).toBe(KEY)
    })

    it("is not in any error text", async () => {
        h.secrets = { aiProviders: { openai: KEY } }
        pretendFetch(failure(401, `Incorrect API key provided: ${KEY}`))
        const result = await completeLLM({ providerId: "openai", model: "", options: { prompt: "a" } })
        expect(result.error).toBe("Incorrect API key provided: ***")
        const status = await aiGetModelStatus({ engineId: "openai" })
        expect(status.openai.error).toBe("Incorrect API key provided: ***")
    })

    it("is all that is asked about OpenCode and another AI", async () => {
        h.secrets = { aiProviders: { opencode: KEY } }
        pretendFetch(failure(500))
        expect((await aiGetModelStatus({ engineId: "opencode" })).opencode).toEqual({ ready: true })
        expect((await aiGetModelStatus({ engineId: "custom" })).custom).toEqual({ ready: true })
        expect(calls).toHaveLength(0)
    })
})

describe("what is sent and read", () => {
    const options = {
        prompt: "not used",
        systemPrompt: "rules",
        messages: [
            { role: "system", content: "left out" },
            { role: "user", content: "one" },
            { role: "assistant", content: "two" },
            { role: "user", content: "three" }
        ] as any
    }
    const turns = [
        { role: "user", content: "one" },
        { role: "assistant", content: "two" },
        { role: "user", content: "three" }
    ]
    const ask = async (providerId: any, response: Response, model = "") => {
        h.secrets = { aiProviders: { [providerId]: KEY } }
        pretendFetch(response)
        const result = await completeLLM({ providerId, model, address: "https://api.example.com/v1", options })
        return { result, body: calls[0]?.body }
    }

    it("sends the conversation in the form of each AI", async () => {
        for (const providerId of ["openai", "opencode", "ollama"]) expect((await ask(providerId, answer("a"))).body.messages).toEqual([{ role: "system", content: "rules" }, ...turns])

        const claude = (await ask("anthropic", reply(200, { content: [{ type: "text", text: "a" }] }))).body
        expect(claude).toMatchObject({ system: "rules", messages: turns })

        const gemini = (await ask("google", reply(200, { candidates: [{ content: { parts: [{ text: "a" }] } }] }))).body
        expect(gemini.contents.map((c: any) => [c.role, c.parts[0].text])).toEqual([
            ["user", "one"],
            ["model", "two"],
            ["user", "three"]
        ])
    })

    it("sends OpenAI no temperature for a model that thinks", async () => {
        const old = (await ask("openai", answer("a"), "gpt-4o-mini")).body
        expect(old).toMatchObject({ temperature: 0, max_completion_tokens: 1024 })
        expect(old.max_tokens).toBeUndefined()
        for (const model of ["o3", "gpt-5-mini", "gpt-6"]) expect((await ask("openai", answer("a"), model)).body.temperature).toBeUndefined()
    })

    it("lists the chat models of OpenAI", async () => {
        pretendFetch(reply(200, { data: ["o4-mini", "chatgpt-4o-latest", "gpt-5", "text-embedding-3-small", "whisper-1", "tts-1", "dall-e-3", "gpt-4o-search-preview"].map((id) => ({ id })) }))
        expect((await getModels({ providerId: "openai", key: KEY })).map((m) => m.id)).toEqual(["chatgpt-4o-latest", "gpt-5", "o4-mini"])
    })

    it("leaves out what can not chat for another AI", async () => {
        pretendFetch(reply(200, { data: ["llama-3-instruct", "text-embedding-3-small", "whisper-1", "tts-1", "dall-e-3", "mistral"].map((id) => ({ id })) }))
        expect((await getModels({ providerId: "custom", address: "api.example.com/v1" })).map((m) => m.id)).toEqual(["llama-3-instruct", "mistral"])
    })

    it("says when the answer of Claude was cut off", async () => {
        const { result } = await ask("anthropic", reply(200, { stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }))
        expect(result.error).toContain("cut off")
    })

    it("never returns the thinking", async () => {
        expect((await ask("opencode", answer("the answer", { reasoning_content: "thoughts", reasoning: "more" }))).result).toEqual({ text: "the answer" })
        expect((await ask("custom", answer("<think>thoughts</think>\nthe answer"))).result).toEqual({ text: "the answer" })

        const empty = await ask("opencode", reply(200, { choices: [{ message: { content: "", reasoning_content: "thoughts" }, finish_reason: "length" }] }))
        expect(empty.result.text).toBe("")
        expect(empty.result.error).toContain("cut off")
    })
})

describe("with the pretend AI", () => {
    it("connects, refuses a wrong key and a wrong port, and answers", async () => {
        const server = await startPretendAi(0)
        const address = `http://127.0.0.1:${server.address().port}/v1`
        try {
            expect(await connectAi({ providerId: "custom", key: "wrong-key", address, model: "pretend" })).toEqual({ ok: false, reason: "key" })
            expect(await connectAi({ providerId: "custom", key: "test-key", address, model: "pretend" })).toEqual({ ok: true })
            expect(await getModels({ providerId: "custom", address })).toEqual([{ id: "pretend", name: "pretend" }])

            const result = await completeLLM({ providerId: "custom", model: "pretend", address, options: { prompt: "the man who climbed a tree" } })
            expect(JSON.parse(result.text).places[0]).toMatchObject({ book: "Luke", chapter: 19, from: 1, to: 10, key: 4 })
        } finally {
            server.closeAllConnections()
            await new Promise((resolve) => server.close(resolve))
        }
        expect(await connectAi({ providerId: "custom", key: "test-key", address, model: "pretend" })).toEqual({ ok: false, reason: "address" })
    })
})
