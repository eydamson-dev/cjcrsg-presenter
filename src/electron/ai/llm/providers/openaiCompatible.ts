// OpenCode (Go or Zen), and any other AI that answers in the form of OpenAI

import { randomUUID } from "crypto"
import { app } from "electron"
import type { LLMCompletionOptions, OpenCodePlan } from "../../../../types/ai/Ai"
import { fetchRequest } from "../../../utils/requests"
import { APIModel, buildMessages, LLM_COMPLETE_TIMEOUT, LLMError, type Connection, type ModelOption } from "./APIProvider"

export const OPENCODE_URLS: { [key in OpenCodePlan]: { chat: string; models: string } } = {
    go: { chat: "https://opencode.ai/inference/go/openai/v1", models: "https://opencode.ai/inference/go/v1/models" },
    zen: { chat: "https://opencode.ai/inference/openai/v1", models: "https://opencode.ai/inference/v1/models" }
}

// a key must not travel unencrypted further than the local network
const LOCAL_HOST = /^(localhost|127(\.\d+){3}|10(\.\d+){3}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|192\.168(\.\d+){2}|.+\.local)$/

/** the base address of "another AI" from what was typed */
export function normalizeAddress(address: string | undefined): string {
    let text = (address || "").trim()
    if (text && !/^[a-z][a-z\d+.-]*:\/\//i.test(text)) text = "https://" + text

    let url: URL
    try {
        url = new URL(text)
    } catch {
        throw new LLMError("address", { kind: "address" })
    }

    const allowed = url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOST.test(url.hostname))
    if (!allowed) throw new LLMError("address", { kind: "address" })

    const path = url.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/i, "")
    return url.origin + path.replace(/\/+$/, "")
}

const NAMES: { [key: string]: string } = { deepseek: "DeepSeek", glm: "GLM", gpt: "GPT", minimax: "MiniMax", mimo: "MiMo" }
/** "deepseek-v4.1-flash" is "DeepSeek V4.1 Flash" */
function readableName(id: string) {
    return id
        .split("-")
        .map((word) => NAMES[word] || word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
}

/** the answer alone: some models put their thinking or a code block around it */
function cleanAnswer(content: string, json: boolean) {
    const text = content.replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim()
    if (!json) return text
    return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
}

class OpenAICompatibleProvider extends APIModel {
    readonly fallbackModel: string

    constructor(readonly id: "opencode" | "custom") {
        super()
        this.fallbackModel = id === "opencode" ? "deepseek-v4.1-flash" : ""
    }

    private getHeaders(apiKey: string, sessionId?: string) {
        const headers: Record<string, string> = { "content-type": "application/json", "user-agent": `CJCRSG-Presenter/${app.getVersion()}` }
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`
        if (this.id === "opencode") headers["x-opencode-session"] = sessionId || randomUUID()
        return headers
    }

    private getUrls(connection: Connection = {}) {
        if (this.id === "opencode") return OPENCODE_URLS[connection.plan || "go"]
        const base = normalizeAddress(connection.address)
        return { chat: base, models: `${base}/models` }
    }

    async fetchModels(apiKey: string, connection?: Connection): Promise<ModelOption[]> {
        try {
            const { data } = await fetchRequest(this.getUrls(connection).models, { headers: this.getHeaders(apiKey), timeout: this.REQUEST_TIMEOUT })
            const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []
            const models: ModelOption[] = list.filter((m: any) => m?.id).map((m: any) => ({ id: m.id, name: m.name || (this.id === "opencode" ? readableName(m.id) : m.id) }))

            // the start model first
            const start = models.find((m) => m.id === this.fallbackModel)
            if (!start) return models
            return [{ ...start, recommended: true }, ...models.filter((m) => m !== start)]
        } catch {
            return []
        }
    }

    async testConnection(apiKey: string, _model: string) {
        if (this.id === "custom") return { ok: false as const, error: "Connect it again" }
        return this.testEndpoint(OPENCODE_URLS.go.models, this.getHeaders(apiKey))
    }

    async complete(apiKey: string, model: string, options: LLMCompletionOptions, connection?: Connection): Promise<string> {
        const messages = buildMessages(options)

        // other programs do not all know "json_schema", so the form is described in words
        if (options.jsonSchema) {
            const form = `Answer only with JSON like this: ${JSON.stringify(options.jsonSchema)}`
            if (messages[0]?.role === "system") messages[0] = { role: "system", content: `${messages[0].content}\n\n${form}` }
            else messages.unshift({ role: "system", content: form })
        }

        // room to think before the answer
        const body: any = { model: model || this.fallbackModel, max_tokens: Math.max(8192, options.maxTokens ?? 0), messages }
        if (options.temperature !== undefined) body.temperature = options.temperature
        if (options.jsonSchema && this.id === "opencode") body.response_format = { type: "json_object" }

        try {
            const url = `${this.getUrls(connection).chat}/chat/completions`
            const { data } = await fetchRequest(url, { method: "POST", body, headers: this.getHeaders(apiKey, options.sessionId), timeout: LLM_COMPLETE_TIMEOUT, signal: options.signal })
            const choice = data?.choices?.[0]
            if (!choice && this.id === "custom") throw new LLMError("This address does not answer like an AI", { kind: "address" })

            // never "reasoning_content" or "reasoning"
            const content = typeof choice?.message?.content === "string" ? choice.message.content : ""
            const answer = cleanAnswer(content, !!options.jsonSchema)
            if (!answer && choice?.finish_reason === "length") throw new Error("Response was cut off at the token limit")

            return answer
        } catch (err) {
            throw this.toLLMError(err)
        }
    }
}

export const opencodeProvider = new OpenAICompatibleProvider("opencode")
export const customProvider = new OpenAICompatibleProvider("custom")
