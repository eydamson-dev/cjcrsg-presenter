import type { OutData } from "../../../types/Output"

export type OnScreenItem = {
    type: "background" | "slide" | "overlay" | "effect" | "scene" | "audio" | "metronome" | "timer"
    id: string
    icon: string
    /** what it's called, or else the label to translate */
    name: string
    label: string
}

type Named = { [id: string]: { name?: string } }
type Sources = {
    hasSlide: boolean
    hasTimer: boolean
    overlays: Named
    effects: Named
    scenes: Named
    audio: Named
    hasMetronome: boolean
    getFileLabel: (path: string) => string
    getBackgroundName: (background: NonNullable<OutData["background"]>) => string
}

/** What is on the screens. Empty when there is only a slide, as "Clear" does the same then. */
export function getOnScreenItems(outs: (OutData | undefined)[], sources: Sources): OnScreenItem[] {
    const items: OnScreenItem[] = []
    const add = (type: OnScreenItem["type"], id: string, icon: string, label: string, name = "") => {
        // the same on many screens
        if (!items.some((item) => item.type === type && item.id === id)) items.push({ type, id, icon, label, name })
    }

    outs.forEach((out) => {
        // one press takes the background off all of the screens
        const background = out?.background
        const path = background?.path || background?.id || ""
        if (background && path) add("background", "", "image", "preview.background", sources.getBackgroundName(background))
        if (out?.scene) add("scene", "", "scene", "clear.scene", sources.scenes[out.scene.id || ""]?.name)

        out?.overlays?.forEach((id) => add("overlay", id, "overlays", "preview.overlays", sources.overlays[id]?.name))
        out?.effects?.forEach((id) => add("effect", id, "effects", "preview.overlays", sources.effects[id]?.name))
    })

    Object.entries(sources.audio).forEach(([path, audio]) => add("audio", path, "audio", "preview.audio", audio.name || sources.getFileLabel(path)))
    if (sources.hasMetronome) add("metronome", "", "metronome", "audio.metronome")
    if (sources.hasTimer) add("timer", "", "clock", "preview.nextTimer")

    if (sources.hasSlide && items.length) items.unshift({ type: "slide", id: "", icon: "slide", label: "preview.slide", name: "" })
    return items
}
