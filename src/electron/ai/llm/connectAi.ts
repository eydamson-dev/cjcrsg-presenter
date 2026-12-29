import type { AiConnectResult, AiFailReason, AIProviderId, OpenCodePlan } from "../../../types/ai/Ai"
import { getAiKey, saveAiKey } from "../setup/aiKeys"
import { getLLMProvider, isKeyOptional } from "./llmProviders"
import { failReason, type Connection, type ModelOption } from "./providers/APIProvider"
import { normalizeAddress } from "./providers/openaiCompatible"

const TEST_PROMPT = 'Answer with the JSON {"ok": true}'
// real questions ask for a form, so a model that can not do that should fail here
const TEST_SCHEMA = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false }

/** asks the AI something small, and saves the key only when it answers */
export async function connectAi(data: { providerId: AIProviderId; key?: string; address?: string; model?: string }): Promise<AiConnectResult> {
    const { providerId, model = "" } = data
    const provider = getLLMProvider(providerId)
    if (!provider) return { ok: false, reason: "other" }

    let address: string | undefined
    let key = ""
    try {
        if (providerId === "custom") address = normalizeAddress(data.address)
        // an empty field means the key that is already saved
        if (providerId !== "ollama") key = data.key?.trim() || getAiKey(providerId, address)
    } catch {
        return { ok: false, reason: providerId === "custom" && !address ? "address" : "other" }
    }

    if (!key && !isKeyOptional(providerId)) return { ok: false, reason: "key" }
    // a key with other characters can not be sent at all
    if (/[^\x21-\x7e]/.test(key)) return { ok: false, reason: "key" }

    const ask = async (connection: Connection): Promise<AiFailReason | null> => {
        try {
            const answer = await provider.complete(key, model, { prompt: TEST_PROMPT, jsonSchema: TEST_SCHEMA }, connection)
            return answer ? null : "other"
        } catch (err) {
            return failReason(err, providerId, model || provider.fallbackModel)
        }
    }

    let plan: OpenCodePlan | undefined = providerId === "opencode" ? "go" : undefined
    let reason = await ask({ address, plan })
    if (providerId === "opencode" && reason === "plan") {
        plan = "zen"
        reason = await ask({ address, plan })
        // Go knew the key, so a refusal here means it has neither plan
        if (reason === "key") reason = "plan"
    }
    if (reason) return { ok: false, reason }

    try {
        if (providerId !== "ollama") saveAiKey(providerId, key, address)
    } catch {
        return { ok: false, reason: "other" }
    }

    return plan ? { ok: true, plan } : { ok: true }
}

/** the models for a key that may not be saved yet, empty when they can not be read */
export async function getModels(data: { providerId: AIProviderId; key?: string; address?: string; plan?: OpenCodePlan }): Promise<ModelOption[]> {
    const { providerId, plan } = data
    try {
        const address = providerId === "custom" ? normalizeAddress(data.address) : undefined
        const key = providerId === "ollama" ? "" : data.key?.trim() || getAiKey(providerId, address)
        if (!key && !isKeyOptional(providerId)) return []

        return await getLLMProvider(providerId).fetchModels(key, { address, plan })
    } catch {
        return []
    }
}
