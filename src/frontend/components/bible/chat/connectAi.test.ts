import { describe, expect, it } from "vitest"
import en from "../../../../../public/lang/en.json"
import type { AiFailReason } from "../../../../types/ai/Ai"
import { connectedAi, failText, modelName, startModel } from "./connectAi"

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
        const reasons: AiFailReason[] = ["key", "plan", "model", "busy", "address", "internet", "time", "other"]
        const texts = [...reasons.map((reason) => failText(reason, "custom")), failText("address", "ollama")]
        expect(new Set(texts).size).toBe(texts.length)
        for (const text of texts) expect((en.bible as Record<string, string>)[text.replace("bible.", "")]).toBeTruthy()
    })
})
