import type { BackgroundStyle, Media, OutBackground, TemplateSettings } from "../../../types/Show"
import type { BackgroundSource } from "../present/backgroundSource"
import { changeStyle } from "../present/backgroundStyle"

// The only place that reads and writes the background of a template. A picture or video is stored as "backgroundPath", like
// in FreeShow. Everything else, like YouTube and cameras, needs more than a path and is stored as "backgroundMedia".

/** The picture, video, online player or input behind a template. It plays over and over without sound. */
export function getTemplateBackground(settings: TemplateSettings | undefined | null): Media | null {
    const own = settings?.backgroundMedia
    const background = own?.path ? own : settings?.backgroundPath ? { path: settings.backgroundPath } : null
    if (!background) return null

    const style = changeStyle(settings?.backgroundStyle)
    return { ...background, loop: true, muted: true, ...(style ? { style } : {}) }
}

/** The way it's put on an output. */
export function getTemplateOutBackground(settings: TemplateSettings | undefined | null): OutBackground | null {
    const background = getTemplateBackground(settings)
    if (!background) return null

    const { path, name, type, cameraGroup, data, style } = background
    // an online player that is not marked as behind the text is cleared by the next slide
    return { path, ...(type ? { name, type } : {}), ...(cameraGroup ? { cameraGroup } : {}), ...(data ? { data } : {}), ...(style ? { style } : {}), loop: true, muted: true, isStandalone: false }
}

export function changeTemplateBackground(settings: TemplateSettings | undefined, source: BackgroundSource): TemplateSettings {
    const changed: TemplateSettings = { ...settings }
    delete changed.backgroundPath
    delete changed.backgroundMedia
    delete changed.backgroundStyle
    delete changed.clearBackground

    if (source.type === "media") {
        const isFile = source.media.type === "image" || source.media.type === "video"
        if (isFile) changed.backgroundPath = source.media.path
        else changed.backgroundMedia = source.media
        return changed
    }

    changed.clearBackground = true
    if (source.type === "color") changed.backgroundColor = source.color
    else delete changed.backgroundColor
    return changed
}

/** Null if the template has no picture or anything else with a style. */
export function changeTemplateStyle(settings: TemplateSettings | undefined, change: BackgroundStyle): TemplateSettings | null {
    if (!getTemplateBackground(settings)) return null

    const changed: TemplateSettings = { ...settings }
    const style = changeStyle(changed.backgroundStyle, change)
    if (style) changed.backgroundStyle = style
    else delete changed.backgroundStyle
    return changed
}

/** For a file picker. Without any path the background is removed. */
export function setTemplateBackgroundPath(settings: TemplateSettings | undefined, path: string): TemplateSettings {
    const changed: TemplateSettings = { ...settings, backgroundPath: path }
    delete changed.backgroundMedia
    delete changed.backgroundStyle
    delete changed.clearBackground
    return changed
}

/** Where an output style has its own template for scripture, by the number of Bibles. */
export const SCRIPTURE_STYLE_KEYS = ["templateScripture", "templateScripture_2", "templateScripture_3", "templateScripture_4"] as const

const DEFAULT_SCRIPTURE = /^scripture(_\d+)?$/

/** All the templates scripture can use without the user choosing another one. The app switches between the default ones by the number of Bibles. */
export function getUsedScriptureTemplates(templates: { [id: string]: { settings?: TemplateSettings } }, chosenId: string, currentId: string, styleTemplateIds: string[]): string[] {
    const ids = [currentId, chosenId, ...styleTemplateIds]
    if (ids.some((id) => DEFAULT_SCRIPTURE.test(id))) ids.push(...Object.keys(templates).filter((id) => DEFAULT_SCRIPTURE.test(id)))

    // the first slide can have another template, which only matters when it has its own background
    const firstIds = ids.map((id) => templates[id]?.settings?.firstSlideTemplate || "").filter((id) => getTemplateBackground(templates[id]?.settings) || templates[id]?.settings?.backgroundColor)

    return [...new Set([...ids, ...firstIds])].filter((id) => templates[id])
}
