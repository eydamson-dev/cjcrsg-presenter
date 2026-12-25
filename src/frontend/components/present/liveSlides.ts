import type { Outputs } from "../../../types/Output"
import type { OutSlide } from "../../../types/Show"
import { getFewestOutputLines, getFewestOutputLinesReveal, getItemWithMostLines } from "../helpers/showActions"
import { _show } from "../helpers/shows"

export interface LiveSlide {
    color: string
    /** progress when a slide is shown some lines at a time */
    line: number
    maxLines: number
    /** the slide is cleared, but its position is remembered */
    cached: boolean
    clickRevealed: boolean
}

/** The slides of a show that are on screen, by their position. */
export function getLiveSlides(outputIds: string[], data: { outputs: Outputs; cleared: { [outputId: string]: OutSlide } }, { showId, layoutId, projectIndex = -1 }: { showId: string; layoutId: string; projectIndex?: number }) {
    const liveSlides: (LiveSlide | undefined)[] = []

    outputIds.forEach((outputId) => {
        const currentOutput = data.outputs[outputId]
        if (!currentOutput || currentOutput.stageOutput) return

        // let currentStyle = $styles[currentOutput?.style || ""] || {}
        const outSlide: Partial<OutSlide> = currentOutput.out?.slide || data.cleared[outputId] || {}
        const index = outSlide.index
        if (index === undefined || outSlide.id !== showId || outSlide.layout !== layoutId || liveSlides[index]) return
        if (projectIndex !== -1 && outSlide.projectIndex !== undefined && outSlide.projectIndex !== projectIndex) return

        const ref = _show(outSlide.id).layouts([outSlide.layout]).ref()[0] || []
        const showSlide = _show(outSlide.id).slides([ref[index]?.id]).get()?.[0] || null

        // get progress of current line division
        // let amountOfLinesToShow: number = currentStyle.lines !== undefined ? Number(currentStyle.lines) : 0
        const amountOfLinesToShow = getFewestOutputLines(data.outputs)
        let line = 0
        let maxLines = 0
        if (amountOfLinesToShow > 0) {
            const slideLines = showSlide ? getItemWithMostLines(showSlide) : 0
            maxLines = slideLines && amountOfLinesToShow < slideLines ? Math.ceil(slideLines / amountOfLinesToShow) : 0
            line = slideLines ? Math.floor(maxLines * ((outSlide.line || 0) / slideLines)) : 0
            if (!maxLines) maxLines = 1
        }

        // lines reveal
        const linesRevealItems = (showSlide?.items || []).filter((a) => a?.lineReveal)
        if (linesRevealItems.length) {
            line = getFewestOutputLinesReveal(data.outputs) - 1
            maxLines = getItemWithMostLines({ items: linesRevealItems })
        }

        liveSlides[index] = { color: currentOutput.color, line, maxLines, cached: !currentOutput.out?.slide, clickRevealed: !!currentOutput.out?.slide?.itemClickReveal }
    })

    return liveSlides
}
