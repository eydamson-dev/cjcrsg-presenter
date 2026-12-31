// What the presenter view of a PowerPoint shows: PowerPointView in the middle, PowerPointSlides on the right

import type { PowerPointSlide } from "../../../../electron/output/ppt/powerPointState"
import type { Outputs } from "../../../../types/Output"
import type { ProjectShowRef } from "../../../../types/Projects"
import type { OutSlide } from "../../../../types/Show"
import { translateText } from "../../../utils/language"
import { getFileName, removeExtension } from "../../helpers/media"

/** As it is called in the service. */
export function getPowerPointName(item: { id: string; name?: string; index?: number }, serviceItems: ProjectShowRef[] = []) {
    const serviceItem = serviceItems[item.index ?? -1]
    return (serviceItem?.id === item.id && serviceItem.name) || item.name || removeExtension(getFileName(item.id))
}

/** What an output shows of this file, null when it is not on the screen. */
export function getLivePowerPoint(outputs: Outputs, path: string): OutSlide | null {
    const showing = Object.values(outputs).find((a) => a.enabled !== false && a.out?.slide?.type === "ppt" && a.out.slide.id === path)
    return showing?.out?.slide || null
}

/** The position of the slide after this one, -1 when there is none. With -1 it is the first one. */
export const getNextIndex = (slides: PowerPointSlide[], index: number) => slides.findIndex((a, i) => i > index && !a.hidden)

/** "3 of 8" */
export const getSlideWords = (position: number, slides: number) => translateText("presentation_control.slide_of", null, [String(position), String(slides)])

/** "3 of 8 · 2 more effects", without the second part when none are left */
export function getBarWords(position: number, slides: number, effectsLeft: number) {
    const words = getSlideWords(position, slides)
    if (effectsLeft < 1) return words

    const effects = translateText(effectsLeft === 1 ? "presentation_control.one_more_effect" : "presentation_control.more_effects", null, [String(effectsLeft)])
    return `${words}  ·  ${effects}`
}
