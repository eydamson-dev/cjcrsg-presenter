import { get } from "svelte/store"
import type { BackgroundStyle, Item, Show, Template, TemplateSettings } from "../../../types/Show"
import { activeProject, activeShow, editingProjectTemplate, projects, projectTemplates, scriptureSettings, showsCache, styles, templates } from "../../stores"
import { newToast, wait } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { getScriptureTemplateId } from "../drawer/bible/scripture"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { downloadOnlineMedia } from "../helpers/media"
import { getAllNormalOutputs } from "../helpers/output"
import { changeTemplateBackground, changeTemplateStyle, getUsedScriptureTemplates, SCRIPTURE_STYLE_KEYS, setTemplateBackgroundPath } from "../helpers/templateBackground"
import { loadAll } from "../library/moveItems"
import type { BackgroundSource } from "./backgroundSource"
import { getBackgroundChanges, getStyleChanges } from "./setBackground"
import type { ShowParts } from "./slideBackgrounds"

const choices = new Map<string, number>()

/** Saving an online picture takes a while, and another one can be chosen meanwhile. The returned function tells if this is still the latest choice. */
export function startChoice(target: string) {
    const choice = (choices.get(target) || 0) + 1
    choices.set(target, choice)
    return () => choices.get(target) === choice
}

/** Returns false if nothing could be changed. An online picture is saved on this computer first. */
export async function setTemplateBackground(templateId: string, source: BackgroundSource) {
    const isLatest = startChoice(`template_${templateId}`)
    const saved = await saveOnlineFile(source)
    // the later choice wins, so this is not a failure
    if (!isLatest()) return true
    if (!canChangeTemplate(templateId)) return false

    const settings = changeTemplateBackground(clone(get(templates)[templateId].settings), saved)
    // one step to undo each time, and it stays on the page that is open
    history({ id: "BACKGROUNDS", newData: { templates: { [templateId]: settings }, shows: {} }, location: { page: "none" } })
    return true
}

/** Changes how the background of this template looks, and of no other. Returns false if nothing could be changed. */
export function setTemplateBackgroundStyle(templateId: string, change: BackgroundStyle) {
    if (!canChangeTemplate(templateId)) return false
    const settings = changeTemplateStyle(clone(get(templates)[templateId].settings), change)
    if (!settings) return false

    // one step to undo while a slider moves
    history({ id: "BACKGROUNDS", newData: { templates: { [templateId]: settings }, shows: {} }, location: { page: "none", override: `template_style_${templateId}_${Object.keys(change).join("_")}` } })
    return true
}

/** Takes the picture or video away. The background color stays. */
export function removeTemplateBackground(templateId: string) {
    if (!canChangeTemplate(templateId)) return
    // an online picture that is still being saved should not come back
    startChoice(`template_${templateId}`)
    const settings = setTemplateBackgroundPath(clone(get(templates)[templateId].settings), "")
    history({ id: "BACKGROUNDS", newData: { templates: { [templateId]: settings }, shows: {} }, location: { page: "none" } })
}

/** A show in an arrangement that might not be the open one. */
type ShownShow = { showId: string; layoutId: string }

/** Used by every scripture from now on, and by those in the service that is open, and the one on the screen. Other services stay as they are. Returns false if nothing could be changed. */
export async function setScriptureBackground(source: BackgroundSource, onScreen?: ShownShow) {
    const isLatest = startChoice("scripture")
    const saved = await saveOnlineFile(source)
    if (!isLatest()) return true

    return changeScripture({
        isLatest,
        changeTemplate: ({ settings }) => ({ settings: changeTemplateBackground(settings, saved) }),
        changeShow: (show, showId) => getBackgroundChanges(show, "all", saved, showId === onScreen?.showId ? onScreen.layoutId : undefined),
        onScreen
    })
}

/** Changes only how the background of all scripture looks, in the same places. A template always plays a video over and over. */
export function setScriptureBackgroundStyle(change: BackgroundStyle) {
    const keys = Object.keys(change).join("_")
    return changeScripture({
        // two different controls don't replace each other
        isLatest: startChoice(`scripture_style_${keys}`),
        changeTemplate: (template) => {
            const settings = changeTemplateStyle(template.settings, change)
            return settings && { settings }
        },
        changeShow: (show) => getStyleChanges(show, "all", change),
        override: `background_style_${keys}`
    })
}

interface ScriptureChange {
    isLatest: () => boolean
    /** Gets a copy. Null if there is nothing to change. */
    changeTemplate: (template: Template) => { settings?: TemplateSettings; items?: Item[] } | null
    /** "templateIds" are the ones that are changed too. */
    changeShow: (show: Show, showId: string, templateIds: string[]) => (Partial<ShowParts> & { settings?: { template: string | null } }) | null
    /** Changes with the same one right after each other become one step to undo. */
    override?: string
    onScreen?: ShownShow
    sharedMessage?: string
}

/** Changes the templates of all scripture, and the scripture in the open service, as one step. Returns false if nothing could be changed. */
export async function changeScripture({ isLatest, changeTemplate, changeShow, override = "", onScreen, sharedMessage = "toast.background_shared_template" }: ScriptureChange) {
    // read after the wait for an online picture, so one that was added meanwhile gets it too
    const showIds = [...new Set([...getOpenShowIds(), ...(onScreen ? [onScreen.showId] : [])])]
    await loadAll(showIds)
    if (!isLatest()) return true

    const { templateIds, isShared } = getScriptureTemplates()
    const newTemplates: { [id: string]: TemplateSettings } = {}
    const newItems: { [id: string]: Item[] } = {}
    templateIds
        .filter((id) => !isShared && canChangeTemplate(id))
        .forEach((id) => {
            const changed = changeTemplate(clone(get(templates)[id]))
            if (changed?.settings) newTemplates[id] = changed.settings
            if (changed?.items) newItems[id] = changed.items
        })
    const changedIds = [...new Set([...Object.keys(newTemplates), ...Object.keys(newItems)])]

    const newShows: { [id: string]: NonNullable<ReturnType<typeof changeShow>> } = {}
    showIds.forEach((id) => {
        const show = get(showsCache)[id]
        const changes = show?.reference?.type === "scripture" ? changeShow(show, id, changedIds) : null
        if (changes) newShows[id] = changes
    })

    const ids = [...changedIds, ...Object.keys(newShows)]
    const isChanged = !!ids.length
    const location = { page: "none" as const, ...(override ? { override: `${override}_${ids.join("_")}` } : {}) }
    if (isChanged) history({ id: "BACKGROUNDS", newData: { templates: newTemplates, shows: newShows, ...(Object.keys(newItems).length ? { items: newItems } : {}) }, location })
    if (isShared) newToast(Object.keys(newShows).length ? "toast.background_only_service" : sharedMessage)
    // the message above already says why, when nothing was changed
    return isChanged || isShared
}

export function canChangeTemplate(templateId: string) {
    const template = get(templates)[templateId]
    const profile = getAccess("templates")
    return !!template && profile.global !== "read" && profile[template.category || ""] !== "read"
}

/** The templates a change for all scripture is for. */
export function getScriptureTemplates() {
    const outputStyles = getAllNormalOutputs().map((output) => get(styles)[output.style || ""])
    // an output can have its own template for scripture
    const styleTemplateIds = outputStyles.flatMap((style) => SCRIPTURE_STYLE_KEYS.map((key) => style?.[key] || "").filter(Boolean))
    const usedIds = getUsedScriptureTemplates(get(templates), get(scriptureSettings).template || "scripture", getScriptureTemplateId(), styleTemplateIds)

    // it would also be behind the songs, if they are shown with the same template
    const songIds = outputStyles.flatMap((style) => [style?.template || "", get(templates)[style?.template || ""]?.settings?.firstSlideTemplate || ""])
    const templateIds = usedIds.filter((id) => !songIds.includes(id))
    // the one that is shown now is also used for the songs, so changing the others would change nothing that is seen
    const currentId = getScriptureTemplateId()
    const shownIds = outputStyles.length ? outputStyles.map((style) => style?.templateScripture || currentId) : [currentId]
    const isShared = shownIds.some((id) => songIds.includes(id)) || (!templateIds.length && !!usedIds.length)
    return { templateIds, isShared }
}

/** True when a background for all scripture would also be behind the songs, so it is not set. */
export const isScriptureTemplateShared = () => getScriptureTemplates().isShared

/** The items of the open service, and the one that is open. */
export function getOpenShowIds() {
    const templateId = get(editingProjectTemplate)
    const service = templateId ? get(projectTemplates)[templateId] : get(projects)[get(activeProject) || ""]
    const items = [...(service?.shows || []), get(activeShow)]
    return [...new Set(items.flatMap((item) => (item?.id && (item.type || "show") === "show" ? [item.id] : [])))]
}

const RETRY_MS = 500
const MAX_WAIT_MS = 20000

/** A template is used for a long time, so it should also work without internet. */
async function saveOnlineFile(source: BackgroundSource): Promise<BackgroundSource> {
    const url = source.type === "media" ? source.media.path || "" : ""
    if (source.type !== "media" || !url.startsWith("http")) return source

    // the first time it only starts the download
    for (let waited = 0; waited < MAX_WAIT_MS; waited += RETRY_MS) {
        const path = await downloadOnlineMedia(url)
        if (path !== url) return { type: "media", media: { ...source.media, path } }
        if (!navigator.onLine) break
        await wait(RETRY_MS)
    }

    // the output tries to save it again when it is shown
    return source
}
