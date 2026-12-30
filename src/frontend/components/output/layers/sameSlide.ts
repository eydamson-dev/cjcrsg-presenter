import type { OutSlide } from "../../../../types/Show"

/** If this is the slide that is shown already, maybe with other content or in a new place, and not a step to another one. */
export function isSameSlide(shown: OutSlide | null | undefined, slide: OutSlide | null | undefined) {
    if (!shown || !slide || shown.id !== slide.id || shown.layout !== slide.layout) return false

    // these have no place in a show
    if (slide.id === "temp" || slide.id === "tempText") {
        const getContent = ({ scripture, tempItems }: OutSlide) => JSON.stringify(scripture || tempItems)
        return getContent(shown) === getContent(slide)
    }

    return shown.index === slide.index || !!slide.silentIndexUpdate
}
