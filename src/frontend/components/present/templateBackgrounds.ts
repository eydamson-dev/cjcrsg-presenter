import { get } from "svelte/store"
import type { BackgroundStyle, Show, TemplateSettings } from "../../../types/Show"
import { activeProject, activeShow, editingProjectTemplate, projects, projectTemplates, scriptureSettings, showsCache, styles, templates } from "../../stores"
import { newToast, wait } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { getScriptureTemplateId } from "../drawer/bible/scripture"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { downloadOnlineMedia } from "../helpers/media"
import { getAllNormalOutputs } from "../helpers/output"
import { changeTemplateBackground, changeTemplateStyle, getUsedScriptureTemplates } from "../helpers/templateBackground"
import { loadAll } from "../library/moveItems"
import type { BackgroundSource } from "./backgroundSource"
import { getBackgroundChanges, getStyleChanges } from "./setBackground"
import type { ShowParts } from "./slideBackgrounds"

const choices = new Map<string, number>()

/** Saving an online picture takes a while, and another one can be chosen meanwhile. The returned function tells if this is still the latest choice. */
function startChoice(target: string) {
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

/** A show in an arrangement that might not be the open one. */
type ShownShow = { showId: string; layoutId: string }

/** Used by every scripture from now on, and by those in the service that is open, and the one on the screen. Other services stay as they are. Returns false if nothing could be changed. */
export async function setScriptureBackground(source: BackgroundSource, onScreen?: ShownShow) {
    const isLatest = startChoice("scripture")
    const saved = await saveOnlineFile(source)
    if (!isLatest()) return true

    return changeScripture(
        isLatest,
        (settings) => changeTemplateBackground(settings, saved),
        (show, layoutId) => getBackgroundChanges(show, "all", saved, layoutId),
        "",
        onScreen
    )
}

/** Changes only how the background of all scripture looks, in the same places. A template always plays a video over and over. */
export function setScriptureBackgroundStyle(change: BackgroundStyle) {
    const keys = Object.keys(change).join("_")
    return changeScripture(
        // two different controls don't replace each other
        startChoice(`scripture_style_${keys}`),
        (settings) => changeTemplateStyle(settings, change),
        (show) => getStyleChanges(show, "all", change),
        `background_style_${keys}`
    )
}

type IsLatest = () => boolean

/** Changes with the same "override" right after each other become one step to undo. */
async function changeScripture(isLatest: IsLatest, changeTemplate: (settings: TemplateSettings | undefined) => TemplateSettings | null, changeShow: (show: Show, layoutId?: string) => ShowParts | null, override = "", onScreen?: ShownShow) {
    // read after the wait for an online picture, so one that was added meanwhile gets it too
    const showIds = [...new Set([...getOpenShowIds(), ...(onScreen ? [onScreen.showId] : [])])]
    await loadAll(showIds)
    if (!isLatest()) return true

    const { templateIds, isShared } = getScriptureTemplates()
    const newTemplates: { [id: string]: TemplateSettings } = {}
    templateIds
        .filter((id) => !isShared && canChangeTemplate(id))
        .forEach((id) => {
            const settings = changeTemplate(clone(get(templates)[id].settings))
            if (settings) newTemplates[id] = settings
        })

    const newShows: { [id: string]: ShowParts } = {}
    showIds.forEach((id) => {
        const show = get(showsCache)[id]
        const changes = show?.reference?.type === "scripture" ? changeShow(show, id === onScreen?.showId ? onScreen.layoutId : undefined) : null
        if (changes) newShows[id] = changes
    })

    const ids = [...Object.keys(newTemplates), ...Object.keys(newShows)]
    const isChanged = !!ids.length
    const location = { page: "none" as const, ...(override ? { override: `${override}_${ids.join("_")}` } : {}) }
    if (isChanged) history({ id: "BACKGROUNDS", newData: { templates: newTemplates, shows: newShows }, location })
    if (isShared) newToast(Object.keys(newShows).length ? "toast.background_only_service" : "toast.background_shared_template")
    // the message above already says why, when nothing was changed
    return isChanged || isShared
}

export function canChangeTemplate(templateId: string) {
    const template = get(templates)[templateId]
    const profile = getAccess("templates")
    return !!template && profile.global !== "read" && profile[template.category || ""] !== "read"
}

const STYLE_KEYS = ["templateScripture", "templateScripture_2", "templateScripture_3", "templateScripture_4"] as const

function getScriptureTemplates() {
    const outputStyles = getAllNormalOutputs().map((output) => get(styles)[output.style || ""])
    // an output can have its own template for scripture
    const styleTemplateIds = outputStyles.flatMap((style) => STYLE_KEYS.map((key) => style?.[key] || "").filter(Boolean))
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
function getOpenShowIds() {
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
