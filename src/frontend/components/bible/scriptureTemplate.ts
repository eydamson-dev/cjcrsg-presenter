import { get } from "svelte/store"
import type { Item, Show, SlideData, TemplateSettings } from "../../../types/Show"
import { activeEdit, activePage, activeStyle, outputs, scriptureSettings, settingsTab, styles, templates } from "../../stores"
import { newToast } from "../../utils/common"
import { setDefaultScriptureTemplates } from "../../utils/createData"
import { translateText } from "../../utils/language"
import { confirmCustom } from "../../utils/popup"
import { getScriptureTemplateId, textKeys } from "../drawer/bible/scripture"
import { getAllNormalOutputs, getFirstActiveOutput } from "../helpers/output"
import { getTemplateBackground } from "../helpers/templateBackground"
import { setScriptureTemplate } from "../present/scriptureLook"

/** The template that all scripture uses because the style of the only output has its own. */
export function getOutputTemplate() {
    if (getAllNormalOutputs().length !== 1) return ""
    return get(styles)[getFirstActiveOutput(get(outputs))?.style || ""]?.templateScripture || ""
}

/** The built-in templates are switched by the number of Bibles. */
export function pickDefaultTemplate(bibleCount: number) {
    const templateId = getScriptureTemplateId()
    if (!bibleCount || !templateId.includes("scripture") || templateId.includes("LT")) return

    const wanted = get(templates)[`scripture_${bibleCount}`] ? `scripture_${bibleCount}` : "scripture"
    if (get(scriptureSettings).template !== wanted) scriptureSettings.update((a) => ({ ...a, template: wanted }))
}

/** Templates from an older version have no places for the verse and the reference. "ask" when it's a template the user made. */
export async function useNewTemplates(ask = false) {
    if (ask && !(await confirmCustom("This will apply the default template, and convert that to the new format. Your current template will not change.<br>You can use it as an example to adapt your existing templates. Continue?"))) return

    setDefaultScriptureTemplates()
    scriptureSettings.update((a) => ({ ...a, template: "scripture" }))
}

/** What the reference looks like with a template from an older version. */
export function setDefaultReference() {
    const settings = get(scriptureSettings)
    if (typeof settings.customText === "string") return

    const customText = Object.entries(textKeys)
        .filter(([key]) => settings[key])
        .map(([_key, text]) => text)
        .join("\n")
    scriptureSettings.set({ ...settings, customText })
}

export function editScriptureTemplate() {
    if (getOutputTemplate()) {
        activeStyle.set(getFirstActiveOutput(get(outputs))?.style || "")
        settingsTab.set("styles")
        activePage.set("settings")
        return
    }

    activeEdit.set({ type: "template", id: getScriptureTemplateId(), items: [] })
    activePage.set("edit")
}

/** Uses a template for all scripture, and says if it was taken. */
export async function chooseScriptureTemplate(templateId: string) {
    const reason = await setScriptureTemplate(templateId)
    if (reason === "locked") return newToast("profile.locked")
    if (reason === "output") return newToast("present.scripture_output_template")

    const name = get(templates)[templateId]?.name || translateText("main.unnamed")
    if (!reason) return newToast(translateText("present.scripture_template_used", null, [name]))

    const bibleCount = Number(templateId.match(/^scripture_(\d+)$/)?.[1]) || 1
    newToast(translateText(bibleCount === 1 ? "present.scripture_template_one" : "present.scripture_template_count", null, [name, String(bibleCount)]))
}

/** A slide of a show that is not stored, so scripture is drawn the way it looks on the screen. */
export function getScripturePreview(settings: TemplateSettings | undefined, items: Item[] = [], values: { [key: string]: any } = {}) {
    const background = getTemplateBackground(settings)
    const layoutSlides = [{ id: "verse", ...(background ? { background: "background" } : {}) }] as SlideData[]
    const slide = { group: null, color: null, notes: "", settings: { color: settings?.backgroundColor }, items, customDynamicValues: values }
    const show = { settings: { activeLayout: "verse" }, reference: { type: "scripture" }, slides: { verse: slide }, layouts: { verse: { slides: layoutSlides } }, media: background ? { background } : {} } as unknown as Show

    return { show, layoutSlides }
}
