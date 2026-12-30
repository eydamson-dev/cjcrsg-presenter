import type { AIProviderId, ModelOption } from "../../../../types/ai/Ai"
import { MODEL_TIMES } from "./modelTimes"

type AiTimes = { [key: string]: number[] }

// how many own answers count
const KEPT_TIMES = 5

/** The parts of the list. The models of OpenCode are sorted by the measured times, and not by the own ones, so the list does not move after an answer. */
export function groupModels(models: ModelOption[], providerId: AIProviderId): { suggested: ModelOption[]; free: ModelOption[]; more: ModelOption[] } {
    const measured = (model: ModelOption) => MODEL_TIMES[model.id]?.fast ?? 1000
    const sorted = providerId === "opencode" ? [...models].sort((a, b) => measured(a) - measured(b)) : models

    return {
        suggested: sorted.filter((a) => a.suggested && !a.free),
        // also a suggested one, as this part warns that it can learn from what is typed
        free: sorted.filter((a) => a.free),
        more: sorted.filter((a) => !a.suggested && !a.free)
    }
}

/** how many of the three bolts are on */
export function getBolts(seconds: number | undefined): 0 | 1 | 2 | 3 {
    if (!seconds) return 0
    if (seconds <= 1.6) return 3
    return seconds <= 3 ? 2 : 1
}

function timeKey(providerId: AIProviderId, modelId: string, long: boolean) {
    return `${providerId}/${modelId}/${long ? "long" : "fast"}`
}

/** The seconds a model takes: the middle of its last answers here, or else the measured time. Undefined when it is not known. */
export function getTime(model: Pick<ModelOption, "id" | "effort">, long: boolean, providerId: AIProviderId, times: AiTimes = {}): number | undefined {
    const thinksLonger = long && !!model.effort?.long
    const own = [...(times[timeKey(providerId, model.id, thinksLonger)] || [])].sort((a, b) => a - b)
    if (!own.length) return providerId === "opencode" ? MODEL_TIMES[model.id]?.[thinksLonger ? "long" : "fast"] : undefined

    const half = Math.floor(own.length / 2)
    const middle = own.length % 2 ? own[half] : (own[half - 1] + own[half]) / 2
    return round(middle)
}

/** the times with one more answer in it */
export function addTime(times: AiTimes = {}, providerId: AIProviderId, modelId: string, long: boolean, seconds: number): AiTimes {
    const key = timeKey(providerId, modelId, long)
    return { ...times, [key]: [...(times[key] || []), round(seconds)].slice(-KEPT_TIMES) }
}

// never 0, that is a time that is not known
function round(seconds: number) {
    return Math.max(0.1, Math.round(seconds * 10) / 10)
}
