export type AIProviderId = "ollama" | "anthropic" | "openai" | "google" | "opencode" | "custom"
export type OpenCodePlan = "go" | "zen"
/** why an AI did not answer, so the window can say it in plain words */
export type AiFailReason = "key" | "plan" | "model" | "limit" | "busy" | "address" | "internet" | "time" | "other"
export type AiConnectResult = { ok: true; plan?: OpenCodePlan } | { ok: false; reason: AiFailReason }

/** how much a model thinks, in its own words. Without "long" it has only one way to answer. */
export interface ModelEffort {
    fast: string
    long?: string
}

export interface ModelOption {
    id: string
    name: string
    recommended?: boolean // the start model

    // only known for OpenCode
    free?: boolean
    training?: boolean // it learns from what is typed
    suggested?: boolean
    effort?: ModelEffort
    plan?: "zen" // it needs the address of Zen, also with a Go key
}

export type AiFeatureState = "starting" | "listening" | "stopped" | "error" | "llm_paused"

export interface AiFeatureStatus {
    state: AiFeatureState
    message?: string
    keyless?: boolean
}

export interface MatchResult {
    type: "scripture" | "scripture_version" | "lyrics" | "quote" | "announcement" | "empty"
    content: string // "scripture" = reference (e.g., "Genesis 1:1")
    confidence: number // 1-100

    scriptureMatchType?: "content"
    scriptureTranslation?: string
    scriptureIsNewTranslation?: boolean
}

export interface AiSuggestion {
    id: string
    action: string
    content: string
    timestamp: number
    confidence: number
    trigger?: () => void

    scriptureTranslation?: string
}

// models

export interface EngineStatus {
    ready: boolean
    error?: string
    unsupported?: boolean

    localPath?: string | null
    downloadedModels?: string[]
}

export interface AiSetupOptions {
    action: "download" | "cancel" | "delete" | "verify"
    engineId: string
    modelId?: string
    customPath?: string
}

export interface LLMCompletionOptions {
    systemPrompt?: string
    prompt: string
    jsonSchema?: any
    temperature?: number
    maxTokens?: number
    signal?: AbortSignal
    /** the whole conversation with the last question in it, "prompt" is not used when this is set */
    messages?: { role: "user" | "assistant"; content: string }[]
    sessionId?: string
}
