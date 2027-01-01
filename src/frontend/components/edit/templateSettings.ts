import { get } from "svelte/store"
import type { TemplateSettings } from "../../../types/Show"
import { templates } from "../../stores"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { canChangeTemplate } from "../present/templateBackgrounds"

/** Changes only these settings of a template. Changes of the same ones right after each other are one step to undo. */
export function setTemplateSettings(templateId: string, values: TemplateSettings) {
    if (!canChangeTemplate(templateId)) return

    const changes: TemplateSettings = { ...values }
    // there is no slide to place before the others without a first slide
    if ("firstSlideTemplate" in changes && !changes.firstSlideTemplate) changes.createFirstSlide = false

    const old: TemplateSettings = get(templates)[templateId].settings || {}
    const keys = Object.keys(changes) as (keyof TemplateSettings)[]
    if (keys.every((key) => old[key] === changes[key])) return

    const settings = { ...clone(old), ...changes }
    // through "BACKGROUNDS", so the screen keeps the old template while the outputs are locked
    history({ id: "BACKGROUNDS", newData: { templates: { [templateId]: settings }, shows: {} }, location: { page: "none", override: `template_settings_${templateId}_${keys.join("_")}` } })
}
