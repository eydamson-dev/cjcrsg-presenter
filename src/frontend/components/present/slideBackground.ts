import type { Media, Show, SlideData } from "../../../types/Show"
import { Main } from "../../../types/IPC/Main"
import { requestMain } from "../../IPC/main"
import { slideHasAction } from "../actions/actions"
import { getExtension, getMedia, getMediaType, mediaSize } from "../helpers/media"
import { toHexColor } from "./textColors"

export interface SlideBackground {
    type: "color" | "picture" | "video"
    /** the color, or the average color of the picture */
    color: string
}

/** The picture or video behind a slide. It continues on the next slides, until there is a new one. */
export function getBackgroundMedia(show: Show | undefined, layoutSlides: SlideData[], index: number): { media: Media; isOwn: boolean } | null {
    const layoutSlide = layoutSlides[index]
    if (!show || !layoutSlide) return null

    const own = layoutSlide.background && show.media?.[layoutSlide.background]
    if (own) return { media: own, isOwn: true }

    const slideImage = show.slides?.[layoutSlide.id]?.settings?.backgroundImage
    if (slideImage) return { media: { path: slideImage } as Media, isOwn: true }

    let media: Media | null = null
    layoutSlides.slice(0, index + 1).forEach((slide, i) => {
        if (slide.disabled && i !== index) return
        if (slideHasAction(slide.actions, "clear_background")) media = null
        else if (slide.background) media = show.media?.[slide.background] || null

        // played once
        if (media?.loop === false) media = null
    })
    return media ? { media, isOwn: false } : null
}

const NO_COLOR = "#000000"

/** The color text has to be readable on. */
export async function getSlideBackground(show: Show | undefined, layoutSlides: SlideData[], index: number, styleColor = ""): Promise<SlideBackground> {
    const background = getBackgroundMedia(show, layoutSlides, index)
    const path = background?.media.path || background?.media.id || ""
    if (path) {
        const isVideo = background?.media.type === "player" || getMediaType(getExtension(path)) === "video"
        return { type: isVideo ? "video" : "picture", color: await getPictureColor(path) }
    }

    const slideColor = show?.slides?.[layoutSlides[index]?.id]?.settings?.color
    return { type: "color", color: toHexColor(slideColor) || toHexColor(styleColor) || NO_COLOR }
}

const pictureColors = new Map<string, Promise<string>>()
function getPictureColor(path: string) {
    let color = pictureColors.get(path)
    if (!color) {
        color = loadPictureColor(path)
        pictureColors.set(path, color)
    }
    return color
}

async function loadPictureColor(path: string) {
    // the thumbnail is small, and also works for videos
    const thumbnail = (await getMedia(path, mediaSize.drawerSize))?.thumbnail || ""
    if (!thumbnail || thumbnail.startsWith("http")) return NO_COLOR

    const data = await requestMain(Main.IMAGE_COLOR, { path: thumbnail }, undefined, 3000)
    return toHexColor(data?.color || "") || NO_COLOR
}
