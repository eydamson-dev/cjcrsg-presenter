import { get } from "svelte/store"
import type { Show, TemplateSettings } from "../../../types/Show"
import { activeProject, activeShow, editingProjectTemplate, projects, projectTemplates, scriptureSettings, showsCache, styles, templates } from "../../stores"
import { newToast, wait } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { getScriptureTemplateId } from "../drawer/bible/scripture"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { downloadOnlineMedia } from "../helpers/media"
import { getAllNormalOutputs } from "../helpers/output"
import { changeTemplateBackground, getUsedScriptureTemplates } from "../helpers/templateBackground"
import { loadAll } from "../library/moveItems"
import type { BackgroundSource } from "./backgroundSource"
import { getBackgroundChanges } from "./setBackground"

type ShowChanges = Pick<Show, "layouts" | "media" | "slides">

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

/** Used by every scripture from now on, and by those in the service that is open. Other services stay as they are. Returns false if nothing could be changed. */
export async function setScriptureBackground(source: BackgroundSource) {
    const isLatest = startChoice("scripture")
    const saved = await saveOnlineFile(source)
    if (!isLatest()) return true

    // read after the wait, so one that was added meanwhile gets it too
    const showIds = getOpenShowIds()
    await loadAll(showIds)
    if (!isLatest()) return true

    const { templateIds, isOnlyForSongs } = getScriptureTemplates()
    const newTemplates: { [id: string]: TemplateSettings } = {}
    templateIds.filter(canChangeTemplate).forEach((id) => (newTemplates[id] = changeTemplateBackground(clone(get(templates)[id].settings), saved)))

    const newShows: { [id: string]: ShowChanges } = {}
    showIds.forEach((id) => {
        const show = get(showsCache)[id]
        const changes = show?.reference?.type === "scripture" ? getBackgroundChanges(show, "all", saved) : null
        if (changes) newShows[id] = changes
    })

    const isChanged = !!Object.keys(newTemplates).length || !!Object.keys(newShows).length
    if (isChanged) history({ id: "BACKGROUNDS", newData: { templates: newTemplates, shows: newShows }, location: { page: "none" } })
    if (isOnlyForSongs) newToast("toast.background_only_service")
    // the message above already says why, when nothing was changed
    return isChanged || isOnlyForSongs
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
    return { templateIds, isOnlyForSongs: !templateIds.length && !!usedIds.length }
}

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
