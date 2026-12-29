import { get } from "svelte/store"
import type { Show, TemplateSettings } from "../../../types/Show"
import { activeProject, activeShow, editingProjectTemplate, projects, projectTemplates, scriptureSettings, showsCache, styles, templates } from "../../stores"
import { wait } from "../../utils/common"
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

/** Returns false if nothing could be changed. An online picture is saved on this computer first. */
export async function setTemplateBackground(templateId: string, source: BackgroundSource) {
    const saved = await saveOnlineFile(source)
    if (!canChangeTemplate(templateId)) return false

    const settings = changeTemplateBackground(clone(get(templates)[templateId].settings), saved)
    // no "override", as that would make several backgrounds one step to undo
    history({ id: "UPDATE", newData: { key: "settings", data: settings }, oldData: { id: templateId }, location: { page: "edit", id: "template_settings" } })
    return true
}

/** Used by every scripture from now on, and by those in the service that is open. Other services stay as they are. Returns false if nothing could be changed. */
export async function setScriptureBackground(source: BackgroundSource) {
    const showIds = getOpenShowIds()
    const [saved] = await Promise.all([saveOnlineFile(source), loadAll(showIds)])

    const newTemplates: { [id: string]: TemplateSettings } = {}
    getScriptureTemplates()
        .filter(canChangeTemplate)
        .forEach((id) => (newTemplates[id] = changeTemplateBackground(clone(get(templates)[id].settings), saved)))

    const newShows: { [id: string]: ShowChanges } = {}
    showIds.forEach((id) => {
        const show = get(showsCache)[id]
        const changes = show?.reference?.type === "scripture" ? getBackgroundChanges(show, "all", saved) : null
        if (changes) newShows[id] = changes
    })

    if (!Object.keys(newTemplates).length && !Object.keys(newShows).length) return false
    history({ id: "BACKGROUNDS", newData: { templates: newTemplates, shows: newShows }, location: { page: "none" } })
    return true
}

export function canChangeTemplate(templateId: string) {
    const template = get(templates)[templateId]
    const profile = getAccess("templates")
    return !!template && profile.global !== "read" && profile[template.category || ""] !== "read"
}

const STYLE_KEYS = ["templateScripture", "templateScripture_2", "templateScripture_3", "templateScripture_4"] as const

function getScriptureTemplates() {
    // an output can have its own template for scripture
    const styleTemplateIds = getAllNormalOutputs().flatMap((output) => {
        const style = get(styles)[output.style || ""]
        // it would also be behind the songs, if they are shown with the same template
        return STYLE_KEYS.map((key) => style?.[key] || "").filter((id) => id && id !== style?.template)
    })
    return getUsedScriptureTemplates(get(templates), get(scriptureSettings).template || "scripture", getScriptureTemplateId(), styleTemplateIds)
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
