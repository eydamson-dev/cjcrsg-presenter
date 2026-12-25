import type { Slide } from "../../../types/Show"
import { replaceVirtualBreaks } from "../../show/slides"

/** The words on a slide, line by line. */
export function getSlideLines(slide: Slide | undefined) {
    return (slide?.items || [])
        .flatMap((item) => item?.lines || [])
        .map((line) => replaceVirtualBreaks((line?.text || []).map((text) => text?.value || "").join(""), "\n").trim())
        .filter(Boolean)
}
