// OpenCode (Go or Zen), and any other AI that answers in the form of OpenAI

import { randomUUID } from "crypto"
import { app } from "electron"
import type { LLMCompletionOptions, ModelEffort, OpenCodePlan } from "../../../../types/ai/Ai"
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

/** "low, high, max" is fast with "low" and long with "high" */
function readEffort(levels: any): ModelEffort | undefined {
    if (!Array.isArray(levels) || !levels.length) return undefined
    const fast = levels[0]
    const long = fast === "high" ? "max" : "high"
    return levels.includes(long) ? { fast, long } : { fast }
}

/** a model in the list of OpenCode */
function readModel(m: any): ModelOption {
    const price = m.cost?.text
    const free = [price?.input?.price, price?.output?.price].every((a) => Number(a ?? NaN) === 0)
    const effort = readEffort(m.capabilities?.reasoning?.effort)

    let name: string = m.name || readableName(m.id)
    // "DeepSeek V4.1 Flash 1214 Fast" has the month and day in it
    name = name.replace(/ (0[1-9]|1[0-2])([0-2]\d|3[01])(?= |$)/, "")
    // the list has its own part for these
    if (free) name = name.replace(/ free$/i, "")

    return { id: m.id, name, ...(free && { free }), ...(m.go?.training && { training: true }), ...(m.go?.featured && { suggested: true }), ...(effort && { effort }) }
}

/** the answer alone: some models put their thinking or a code block around it */
function cleanAnswer(content: string, json: boolean) {
    const text = content.replace(/^\s*<think>[\s\S]*?<\/think>/, "").trim()
    if (!json) return text
    return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
}

const canChat = (m: any) => !m.type || m.type === "chat"
// other services often give no type. Fewer words than for OpenAI, as many chat models are called "instruct"
const NOT_CHAT = /embed|whisper|(^|[-/])tts|transcri|dall-e|sora|moderation|rerank|realtime|gpt-image|stable-diffusion/i

class OpenAICompatibleProvider extends APIModel {
    readonly fallbackModel: string

    constructor(readonly id: "opencode" | "custom") {
        super()
        this.fallbackModel = id === "opencode" ? "deepseek-v4.1-flash-fast" : ""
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
            if (this.id === "custom") return (await this.readList(apiKey, connection)).filter((m) => canChat(m) && !NOT_CHAT.test(m.id)).map((m) => ({ id: m.id, name: m.name || m.id }))

            const plan = connection?.plan || "go"
            // the free models of Zen work with a Go key too, but the list of Go is enough
            const [list, zenList] = await Promise.all([this.readList(apiKey, { plan }), plan === "go" ? this.readList(apiKey, { plan: "zen" }).catch(() => []) : []])

            const models = list.filter(canChat).map(readModel)
            const freeZen = zenList
                .filter((m) => canChat(m) && !list.some((a) => a.id === m.id))
                .map(readModel)
                .filter((m) => m.free)
                .map((m) => ({ ...m, plan: "zen" as const }))

            // the start model first
            const start = models.find((m) => m.id === this.fallbackModel)
            const others = [...models.filter((m) => m !== start), ...freeZen]
            return start ? [{ ...start, recommended: true, suggested: true }, ...others] : others
        } catch {
            return []
        }
    }

    private async readList(apiKey: string, connection?: Connection): Promise<any[]> {
        const { data } = await fetchRequest(this.getUrls(connection).models, { headers: this.getHeaders(apiKey), timeout: this.REQUEST_TIMEOUT })
        const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []
        return list.filter((m) => m?.id)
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
        const effort = this.id === "opencode" ? connection?.effort : undefined

        try {
            const url = `${this.getUrls(connection).chat}/chat/completions`
            const headers = this.getHeaders(apiKey, options.sessionId)
            const send = (content: any) => fetchRequest(url, { method: "POST", body: content, headers, timeout: LLM_COMPLETE_TIMEOUT, signal: options.signal })

            const { data } = await send(effort ? { ...body, reasoning_effort: effort } : body).catch((err) => {
                // a server can refuse the effort that its own list has
                if (effort && err?.response?.status === 400) return send(body)
                throw err
            })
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
