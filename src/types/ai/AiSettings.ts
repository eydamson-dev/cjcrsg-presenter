import type { ModelEffort, ModelOption } from "./Ai"

export interface AiSettings {
    enabled?: boolean
    stt?: SttSettings
    llm?: LlmSettings

    scripture?: AiScriptureSettings
}

interface SttSettings {
    // enabled?: boolean
    micDeviceId?: string

    engine?: string
    // per-engine options
    engineOptions?: {
        [key: string]: SttEngineOptions
    }
}

export interface SttEngineOptions {
    customPath?: string

    language?: string // transcription language
    model?: string
    customModelPath?: string

    // WIP interpretationMode
    interpretationMode?: boolean
    listenLanguage?: string
    spokenLanguages?: string[]
}

export interface LlmSettings {
    provider?: string
    model?: string
    listed?: { id: string; name: string; free?: boolean } // how the list calls the chosen model, only for that id
    address?: string // custom
    plan?: "go" | "zen" // opencode, of the key
    modelPlan?: "zen" // opencode, when the model needs another plan than the key has
    effort?: ModelEffort // opencode, of the chosen model
    thinkLonger?: boolean
    times?: { [key: string]: number[] } // seconds of the last answers, see aiModels.ts
    kept?: { key: string; models: ModelOption[] } // the last list of models, with its listKey
}

export type ConfidenceLevels = "ask" | "highest" | "high" | "medium"
interface AiScriptureSettings {
    confidence?: ConfidenceLevels
}
