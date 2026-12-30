import type { AIProviderId, LLMCompletionOptions, OpenCodePlan } from "../../../types/ai/Ai"
import { getAiKey, hideKey } from "../setup/aiKeys"
import { anthropicProvider } from "./providers/anthropic"
import { failReason, type APIModel } from "./providers/APIProvider"
import { googleProvider } from "./providers/google"
import { ollamaProvider } from "./providers/ollama"
import { openaiProvider } from "./providers/openai"
import { customProvider, normalizeAddress, opencodeProvider } from "./providers/openaiCompatible"

export const llmProviders: { [key in AIProviderId]: APIModel } = {
    anthropic: anthropicProvider,
    openai: openaiProvider,
    google: googleProvider,
    ollama: ollamaProvider,
    opencode: opencodeProvider,
    custom: customProvider
}

export function getLLMProvider(id: AIProviderId) {
    return llmProviders[id]
}

/** these work without a key */
export function isKeyOptional(providerId: AIProviderId) {
    return providerId === "ollama" || providerId === "custom"
}

export async function completeLLM(data: { providerId: AIProviderId; model: string; address?: string; plan?: OpenCodePlan; effort?: string; options: LLMCompletionOptions }): Promise<{ text: string; error?: string; code?: string; retryAfter?: number }> {
    let key = ""
    try {
        const address = data.providerId === "custom" ? normalizeAddress(data.address) : undefined
        key = getAiKey(data.providerId, address)
        if (!key && !isKeyOptional(data.providerId)) return { text: "", error: "Missing API key", code: "key" }

        const text = await llmProviders[data.providerId].complete(key, data.model, data.options, { address, plan: data.plan, effort: data.effort })
        return { text }
    } catch (err: any) {
        return { text: "", error: hideKey(err?.message, key), code: failReason(err, data.providerId, data.model), retryAfter: err?.retryAfter }
    }
}
