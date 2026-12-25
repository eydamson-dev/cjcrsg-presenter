import { get } from "svelte/store"
import { outLocked, outputs } from "../../stores"
import { customActionActivation } from "../actions/actions"
import { getActiveOutputs, setOutput } from "../helpers/output"
import { checkActionTrigger, getFewestOutputLines, getItemWithMostLines, updateOut } from "../helpers/showActions"
import { _show } from "../helpers/shows"

/** Puts a slide on screen. Clicking the slide that is already there shows its next lines, if it has more. */
export function playSlide(e: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean }, showId: string, layoutId: string, index: number) {
    // TODO: duplicate function of "preview:126 - updateOut"
    if (get(outLocked) || e.ctrlKey || e.metaKey || e.shiftKey) return false

    customActionActivation("slide_click")

    const slideRef = _show(showId).layouts([layoutId]).ref()[0] || []

    const data = slideRef[index]?.data
    checkActionTrigger(data, index)
    // allow custom actions to trigger first
    setTimeout(() => {
        // get line
        const outputId = getActiveOutputs(get(outputs), true, true, true)[0]
        const outSlide = get(outputs)[outputId]?.out?.slide || null
        const isSameSlide = !!outSlide && outSlide.id === showId && outSlide.layout === layoutId && outSlide.index === index
        const amountOfLinesToShow = getFewestOutputLines()
        const showSlide = _show(showId).slides([slideRef[index]?.id]).get()?.[0]
        let line = 0
        if (isSameSlide && amountOfLinesToShow > 0) {
            line = (outSlide.line || 0) + amountOfLinesToShow

            const slideLines = showSlide ? getItemWithMostLines(showSlide) : 0
            // loop back to line start
            if (line >= slideLines) line = 0
        }

        // get item click reveal
        const clickRevealItems = Array.isArray(showSlide?.items) ? showSlide.items.filter((a) => a?.clickReveal) : []
        const isRevealed = clickRevealItems.length ? !!outSlide?.itemClickReveal : true
        // WIP this does not toggle on click
        const itemClickReveal = isSameSlide && !!clickRevealItems.length

        // get lines reveal
        const linesRevealItems = Array.isArray(showSlide?.items) ? showSlide.items.filter((a) => a?.lineReveal) : []
        let revealCount = 0
        if (isSameSlide && linesRevealItems.length && isRevealed) {
            revealCount = (outSlide.revealCount ?? 0) + 1

            // loop back to start
            const maxLines = getItemWithMostLines({ items: linesRevealItems })
            if (revealCount > maxLines) revealCount = 0
        }

        setOutput("slide", { id: showId, layout: layoutId, index, line, revealCount, itemClickReveal })
        updateOut(showId, index, slideRef, !e.altKey)
    })

    return true
}
