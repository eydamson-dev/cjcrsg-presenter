import type { AiFailReason, AIProviderId, LLMCompletionOptions, ModelOption, OpenCodePlan } from "../../../../types/ai/Ai"
import { fetchRequest } from "../../../utils/requests"

export type { ModelOption }

export const LLM_API_TIMEOUT = 12000
export const LLM_COMPLETE_TIMEOUT = 60000

/** what a provider needs besides the key: the address of "another AI", and the plan and effort of OpenCode */
export interface Connection {
    address?: string
    plan?: OpenCodePlan
    effort?: string
}

interface LLMErrorDetails {
    kind?: "time" | "network" | "address"
    status?: number
    type?: string // the name the server gives the error
    code?: string // network error code
    detail?: string // what the server itself said
}

export class LLMError extends Error {
    constructor(
        message: string,
        readonly details: LLMErrorDetails = {}
    ) {
        super(message)
    }
}

export function failReason(err: unknown, providerId: AIProviderId, model: string): AiFailReason {
    if (!(err instanceof LLMError)) return "other"
    const { kind, status, type, code, detail = "" } = err.details
    // the two an owner runs themselves, where a wrong address is the likely mistake
    const local = providerId === "custom" || providerId === "ollama"

    if (kind === "time") return "time"
    if (kind === "address") return "address"
    if (kind === "network") return !local || code === "EAI_AGAIN" || code === "ENETUNREACH" ? "internet" : "address"

    const namesModel = /\bmodel\b/i.test(detail) || (!!model && detail.includes(model))
    if (type === "ModelError") return "model"
    // like "FreeUsageLimitError", it can come with the status of a wrong key or a busy server
    if (type && /UsageLimitError$/.test(type)) return "limit"
    if (providerId === "opencode" && (type === "EntitlementError" || type === "CreditsError")) return "plan"
    // Google answers a wrong key with 400
    if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key/i.test(detail))) return "key"
    if (status === 404) return local && !namesModel ? "address" : "model"
    if (status === 400 && namesModel) return "model"
    if (status === 405 && local) return "address"
    if (status === 429 || status === 503 || status === 529) return "busy"
    return "other"
}

/** the questions and answers to send, starting with a question, without the "system" ones the window can add */
export function conversation(options: LLMCompletionOptions): { role: "user" | "assistant"; content: string }[] {
    const messages = (options.messages || []).filter((m) => (m.role === "user" || m.role === "assistant") && m.content).map(({ role, content }) => ({ role, content }))
    while (messages[0]?.role === "assistant") messages.shift()
    return messages.length ? messages : [{ role: "user", content: options.prompt }]
}

export function buildMessages(options: LLMCompletionOptions): any[] {
    const system = options.systemPrompt ? [{ role: "system", content: options.systemPrompt }] : []
    return [...system, ...conversation(options)]
}

export abstract class APIModel {
    readonly REQUEST_TIMEOUT: number = LLM_API_TIMEOUT
    abstract readonly id: string
    abstract fallbackModel: string

    abstract fetchModels(apiKey: string, connection?: Connection): Promise<ModelOption[]>
    abstract testConnection(apiKey: string, model: string): Promise<{ ok: true } | { ok: false; error: string }>
    abstract complete(apiKey: string, model: string, options: LLMCompletionOptions, connection?: Connection): Promise<string>

    protected toLLMError(err: unknown): Error {
        if (err instanceof LLMError) return err

        const e = err as any
        const code: string | undefined = e?.cause?.code || e?.code
        if (e?.name === "TimeoutError" || e?.name === "AbortError" || ["ECONNABORTED", "ETIMEDOUT", "ERR_CANCELED", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"].includes(code || "")) {
            return new LLMError(e.message || "Request timed out", { kind: "time" })
        }

        const status = e?.response?.status
        if (typeof status === "number") {
            const data = e.response.data
            const errorData = data?.error
            const detail = String((typeof errorData === "string" ? errorData : errorData?.message || data?.message) || "")
            const details = { status, detail, type: errorData?.type }
            if (detail) return new LLMError(detail, details)

            if (status === 401) return new LLMError("Invalid API key", details)
            if (status === 403) return new LLMError("Access forbidden", details)
            if (status === 404) return new LLMError("Model not found", details)
            if (status === 429) return new LLMError("Rate limit exceeded", details)
            if (status >= 500) return new LLMError("Server error", details)
            return new LLMError(`HTTP ${status}`, details)
        }

        // how fetch reports that there was no answer at all
        if (e?.message === "fetch failed" || e?.message === "terminated") return new LLMError(e.cause?.message || "Network error", { kind: "network", code })

        if (err instanceof Error) return err
        return new Error(e?.message || "Network error")
    }

    protected async testEndpoint(url: string, headers: Record<string, string>, method: "GET" | "POST" = "GET", body?: any): Promise<{ ok: true } | { ok: false; error: string }> {
        try {
            await fetchRequest(url, { method, headers, body, timeout: this.REQUEST_TIMEOUT })
            return { ok: true }
        } catch (err) {
            return { ok: false, error: this.toLLMError(err).message }
        }
    }
}
