import type { AiFailReason, AIProviderId, ModelOption } from "../../../../types/ai/Ai"
import type { LlmSettings } from "../../../../types/ai/AiSettings"

export interface AiChoice {
    id: AIProviderId
    title: string
    subtitle: string
}

/** the order of the buttons, texts with a dot are looked up in the language */
export const AI_CHOICES: AiChoice[] = [
    { id: "anthropic", title: "Claude", subtitle: "Anthropic" },
    { id: "openai", title: "ChatGPT, Codex", subtitle: "OpenAI" },
    { id: "google", title: "Gemini", subtitle: "Google" },
    { id: "opencode", title: "OpenCode", subtitle: "bible.ai_go_or_zen" },
    { id: "ollama", title: "Ollama", subtitle: "bible.ai_no_key" },
    { id: "custom", title: "bible.ai_other", subtitle: "bible.ai_type_address" }
]

// used before the list of models is read, and when it can not be
const START_MODELS: { [key in AIProviderId]: string } = {
    anthropic: "claude-haiku-5-5",
    openai: "gpt-4o-mini",
    google: "gemini-3.1-flash-lite",
    opencode: "deepseek-v4.1-flash-fast",
    ollama: "gemma3:4b",
    custom: ""
}

const NAMES: { [key: string]: string } = { deepseek: "DeepSeek", glm: "GLM", gpt: "GPT", minimax: "MiniMax", mimo: "MiMo" }

/** "deepseek-v4.1-flash" is "DeepSeek V4.1 Flash", other AIs keep their own names */
export function modelName(providerId: AIProviderId, id: string): string {
    if (providerId !== "opencode") return id
    return id
        .split("-")
        .map((word) => NAMES[word] || word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
}

/** the version numbers in a model name, without its date or "preview" ending */
function version(id: string): number[] {
    const name = id.replace(/-(preview|exp)\b.*$/, "").replace(/-(\d{8}|\d{4}-\d{2}-\d{2}|\d{4})$/, "")
    return (name.match(/\d+/g) || []).map(Number)
}

function newestFirst(a: string, b: string) {
    const one = version(a)
    const two = version(b)
    for (let i = 0; i < Math.max(one.length, two.length); i++) {
        const difference = (two[i] ?? 0) - (one[i] ?? 0)
        if (difference) return difference
    }
    // the plain name is shorter than a dated or smaller one
    return a.length - b.length
}

export function startModel(providerId: AIProviderId, models: { id: string }[]): string {
    const ids = models.map((model) => model.id)
    if (!ids.length) return START_MODELS[providerId]

    const newest = (fits: (id: string) => boolean) => ids.filter(fits).sort(newestFirst)[0]
    let start: string | undefined
    if (providerId === "anthropic") start = newest((id) => id.includes("haiku")) || START_MODELS.anthropic
    else if (providerId === "openai") start = newest((id) => id.includes("mini"))
    else if (providerId === "google") start = newest((id) => id.includes("flash") && !/image|tts|audio|live/.test(id))
    else if (providerId === "opencode") start = ids.find((id) => id === START_MODELS.opencode)

    return start || ids[0]
}

/** the language key of the sentence that says why it did not work */
export function failText(reason: AiFailReason, providerId: AIProviderId): string {
    if (reason === "address" && providerId === "ollama") return "bible.ai_fail_ollama"
    return `bible.ai_fail_${reason}`
}

/** the chosen model, from its list, or else with what was saved about it */
export function chosenModel(llm: LlmSettings, models: ModelOption[] = []): ModelOption {
    const id = llm.model || ""
    const found = models.find((a) => a.id === id)
    if (found) return found

    const listed = llm.listed?.id === id ? llm.listed : undefined
    return { id, name: listed?.name || modelName(llm.provider as AIProviderId, id), free: listed?.free, plan: llm.modelPlan, effort: llm.effort }
}

/** the settings with this model chosen, what belonged to the one before is gone */
export function withModel(llm: LlmSettings, { id, name, free, plan, effort }: ModelOption): LlmSettings {
    return { ...llm, model: id, modelPlan: plan, effort, listed: { id, name, ...(free && { free }) } }
}

/** one list of models is read for each of these */
export function listKey({ provider, address, plan }: LlmSettings) {
    return [provider, provider === "custom" ? address : "", provider === "opencode" ? plan || "go" : ""].join(" ")
}

// another model can answer these
const MODEL_REASONS: AiFailReason[] = ["limit", "busy", "time", "model", "other"]
// only a changed connection can help with these
const CONNECTION_REASONS: AiFailReason[] = ["key", "plan", "model", "address", "internet"]

/** What the chat says about a question that got no answer, and which buttons help. "$1" in the sentence is the model. */
export function chatError({ error, model, free }: { error: AiFailReason; model?: string; free?: boolean }, providerId: AIProviderId): { text: string; pick: boolean; connect: boolean } {
    if (model && MODEL_REASONS.includes(error)) return { text: `bible.chat_fail_${error === "limit" && free ? "free" : error}`, pick: true, connect: false }

    const text = error === "key" ? "bible.chat_fail_key" : failText(error, providerId)
    return { text, pick: false, connect: CONNECTION_REASONS.includes(error) }
}

/** what the connected AI and its model are called, null when none is connected */
export function connectedAi(llm: LlmSettings | undefined): { title: string; model: string } | null {
    const choice = AI_CHOICES.find((a) => a.id === llm?.provider)
    if (!choice) return null
    return { title: choice.title, model: chosenModel(llm || {}).name }
}
