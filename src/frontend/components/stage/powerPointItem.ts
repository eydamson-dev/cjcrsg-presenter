import type { OutSlide } from "../../../types/Show"

/** What a stage item takes from the PowerPoint on the screen: this slide, or the next one. Null for any other slide. */
export function getPowerPointItem(slide: OutSlide | null | undefined, slideOffset: number): { picture: string; notes: string } | null {
    if (slide?.type !== "ppt") return null

    const { picture = "", nextPicture = "", notes = "", nextNotes = "" } = slide.powerPoint || {}
    if (slideOffset === 0) return { picture, notes }
    if (slideOffset === 1) return { picture: nextPicture, notes: nextNotes }
    return { picture: "", notes: "" }
}
