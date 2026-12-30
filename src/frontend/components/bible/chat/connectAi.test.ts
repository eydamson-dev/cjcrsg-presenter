import { describe, expect, it } from "vitest"
import en from "../../../../../public/lang/en.json"
import type { AiFailReason } from "../../../../types/ai/Ai"
import { chatError, chosenModel, connectedAi, failText, listKey, modelName, startModel, withModel } from "./connectAi"

const list = (...ids: string[]) => ids.map((id) => ({ id }))

describe("names of models", () => {
    it("are readable for OpenCode", () => {
        expect(modelName("opencode", "deepseek-v4.1-flash")).toBe("DeepSeek V4.1 Flash")
        expect(modelName("opencode", "kimi-k3")).toBe("Kimi K3")
        expect(modelName("opencode", "glm-5")).toBe("GLM 5")
    })
    it("stay as they are for the others", () => {
        expect(modelName("openai", "gpt-4o-mini")).toBe("gpt-4o-mini")
    })
    it("say which AI is connected", () => {
        expect(connectedAi({ provider: "opencode", model: "deepseek-v4.1-flash" })).toEqual({ title: "OpenCode", model: "DeepSeek V4.1 Flash" })
        expect(connectedAi({ provider: "none" })).toBeNull()
        expect(connectedAi(undefined)).toBeNull()
    })
})

describe("the start model", () => {
    it("is the newest Haiku for Claude", () => {
        expect(startModel("anthropic", list("claude-opus-5-6", "claude-3-5-haiku-20241022", "claude-haiku-4-5-20251001", "claude-3-haiku-20240307"))).toBe("claude-haiku-4-5-20251001")
        expect(startModel("anthropic", list("claude-opus-5-6"))).toBe("claude-haiku-5-5")
    })
    it("is the newest mini for OpenAI", () => {
        expect(startModel("openai", list("gpt-4o-mini", "gpt-5", "gpt-5-mini-2025-08-07", "gpt-5-mini", "o4-mini"))).toBe("gpt-5-mini")
    })
    it("is the newest flash for Gemini", () => {
        expect(startModel("google", list("gemini-2.5-flash", "gemini-3.1-pro", "gemini-3.1-flash-lite", "gemini-3.1-flash", "gemini-3.1-flash-image", "gemini-flash-latest"))).toBe("gemini-3.1-flash")
    })
    it("is DeepSeek for OpenCode, and the first without it", () => {
        expect(startModel("opencode", list("deepseek-v4.1-flash", "deepseek-v4.1-flash-fast"))).toBe("deepseek-v4.1-flash-fast")
        expect(startModel("opencode", list("kimi-k3"))).toBe("kimi-k3")
    })
    it("is the first for Ollama and another AI", () => {
        expect(startModel("ollama", list("llama3", "gemma3:4b"))).toBe("llama3")
        expect(startModel("custom", list("b", "a"))).toBe("b")
    })
    it("is known without a list", () => {
        expect(startModel("anthropic", [])).toBe("claude-haiku-5-5")
        expect(startModel("opencode", [])).toBe("deepseek-v4.1-flash-fast")
        expect(startModel("custom", [])).toBe("")
    })
})

describe("why it did not work", () => {
    it("has a sentence for each reason", () => {
        const reasons: AiFailReason[] = ["key", "plan", "model", "limit", "busy", "address", "internet", "time", "other"]
        const texts = [...reasons.map((reason) => failText(reason, "custom")), failText("address", "ollama")]
        expect(new Set(texts).size).toBe(texts.length)
        for (const text of texts) expect((en.bible as Record<string, string>)[text.replace("bible.", "")]).toBeTruthy()
    })
})

const sentence = (id: string) => (en.bible as Record<string, string>)[id.replace("bible.", "")]

describe("the error in the chat", () => {
    const show = (error: AiFailReason, model?: string, free?: boolean) => {
        const { text, pick, connect } = chatError({ error, model, free }, "opencode")
        return { words: sentence(text)?.replace("$1", model || ""), pick, connect }
    }

    it("names the model, and offers another one", () => {
        expect(show("limit", "Big Pickle", true)).toEqual({ words: "Big Pickle is free and has reached its limit for now. Try again later, or pick another model.", pick: true, connect: false })
        expect(show("limit", "Kimi K3").words).toBe("Kimi K3 has reached its limit for now. Try again later, or pick another model.")
        expect(show("busy", "Kimi K3").words).toBe("Kimi K3 is busy now. Try again, or pick another model.")
        expect(show("time", "Kimi K3").words).toBe("Kimi K3 took too long to answer. Try again, or pick another model.")
        expect(show("model", "Kimi K3")).toEqual({ words: "Kimi K3 did not work. Pick another model.", pick: true, connect: false })
        expect(show("other", "Kimi K3").words).toBe("Kimi K3 did not give a clear answer. Try again, or pick another model.")
    })
    it("offers the connection when another model can not help", () => {
        for (const reason of ["key", "plan", "address", "internet"] as const) {
            const shown = show(reason, "Big Pickle", true)
            expect(shown).toMatchObject({ pick: false, connect: true })
            expect(shown.words).toBe(sentence(reason === "key" ? "chat_fail_key" : `ai_fail_${reason}`))
        }
    })
    it("keeps the old sentence without a model", () => {
        for (const reason of ["limit", "busy", "time", "other"] as const) expect(show(reason)).toEqual({ words: sentence(`ai_fail_${reason}`), pick: false, connect: false })
        expect(show("model")).toEqual({ words: sentence("ai_fail_model"), pick: false, connect: true })
        expect(show("key").words).toBe(sentence("chat_fail_key"))
    })
})

describe("choosing a model", () => {
    const pickle = { id: "big-pickle", name: "Big Pickle", free: true, plan: "zen" as const }
    const kimi = { id: "kimi-k3", name: "Kimi K3", effort: { fast: "low", long: "high" } }
    const llm = { provider: "opencode", model: "kimi-k3", plan: "go" as const }

    it("saves the plan that a free Zen model needs, and removes it with another one", () => {
        const free = withModel(llm, pickle)
        expect(free).toMatchObject({ model: "big-pickle", plan: "go", modelPlan: "zen", listed: { id: "big-pickle", name: "Big Pickle", free: true } })
        expect(free.effort).toBeUndefined()

        const other = withModel(free, kimi)
        expect(other).toMatchObject({ model: "kimi-k3", plan: "go", effort: kimi.effort })
        expect(other.modelPlan).toBeUndefined()
        expect(other.listed).toEqual({ id: "kimi-k3", name: "Kimi K3" })
    })
    it("keeps what the list says about it, without the list", () => {
        expect(chosenModel(withModel(llm, pickle))).toMatchObject(pickle)
        expect(connectedAi(withModel(llm, { id: "mimo", name: "MiMo-V2.6-Flash" }))?.model).toBe("MiMo-V2.6-Flash")
        // another part of the app chose a model: the name of the one before does not count
        expect(chosenModel({ ...withModel(llm, pickle), model: "glm-5", modelPlan: undefined }).name).toBe("GLM 5")
    })
    it("reads one list for each connection", () => {
        expect(listKey(withModel(llm, pickle))).toBe(listKey(llm))
        expect(listKey({ ...llm, plan: "zen" })).not.toBe(listKey(llm))
        expect(listKey({ provider: "custom", address: "http://one" })).not.toBe(listKey({ provider: "custom", address: "http://two" }))
    })
})
