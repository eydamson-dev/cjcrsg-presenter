import type { OutBackground, Show, Slide, SlideData, Template } from "../../../types/Show"
import { getTemplateBackground } from "../helpers/templateBackground"

/** If the song has its own picture or video, and not just the one from the template it had. That one is kept when it gets another template. */
export function hasOwnBackground(show: Show, layoutId: string, oldTemplateId: string, templates: { [id: string]: Template }): boolean {
    const slides = Object.values(show.slides || {})
    if (slides.some((slide) => slide?.settings?.ownBackground || slide?.settings?.backgroundImage)) return true

    // from before templates marked the media they add
    const templateIds = [oldTemplateId, templates[oldTemplateId]?.settings?.firstSlideTemplate, ...slides.map((slide) => slide?.settings?.template)]
    const templatePaths = templateIds.map((id) => getTemplateBackground(templates[id || ""]?.settings)?.path).filter(Boolean)

    const layoutSlides: SlideData[] = (show.layouts?.[layoutId]?.slides || []).flatMap((data) => (data ? [data, ...Object.values(data.children || {})] : []))
    return layoutSlides.some((data) => {
        const item = show.media?.[data?.background || ""]
        return !!item && !item.fromTemplate && !templatePaths.includes(item.path || item.id)
    })
}

/** A color that was chosen for this slide is kept when the show is opened, or when a song gets another template. */
export function keepOwnColor(slide: Slide, oldSettings: Slide["settings"] | undefined, isKept: boolean) {
    if (!oldSettings?.ownBackground) return
    if (!isKept) {
        delete slide.settings.ownBackground
        return
    }

    if (oldSettings.color) slide.settings.color = oldSettings.color
    else delete slide.settings.color
}

/** If the background on the screen has to go when a slide without a background is shown. One that was started by itself, like from the Media tab, stays. */
export function isLeftOverBackground(background: OutBackground | null | undefined, showId: string): boolean {
    if (!background?.showId) return false
    if (background.showId !== showId) return true

    // a video that plays once goes on over the next slides of the same show
    return background.loop !== false && !background.isStandalone
}
