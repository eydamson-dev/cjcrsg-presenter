import { get } from "svelte/store"
import type { Item, Show, Slide, Template } from "../../../types/Show"
import { categories, drawerTabsData, scriptures, showsCache, styles, templates } from "../../stores"
import { getScriptureTemplateId } from "../drawer/bible/scripture"
import { getItemText } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { getAllNormalOutputs, getFirstActiveOutput } from "../helpers/output"
import { isSlideLocked } from "../helpers/show"
import { loadAll } from "../library/moveItems"
import { canChangeShow } from "./setBackground"
import { canChangeTemplate, changeScripture, getOpenShowIds, startChoice } from "./templateBackgrounds"
import { changeTextItem, isTextItem, type TextChange } from "./textStyles"
import { changeItemWithTool, type ToolChange } from "./textTools"

// The look of all scripture: its templates, and the scripture in the open service. What is on the screen waits for "Update screen".

export type ScripturePart = "verse" | "reference"

// WHICH PART

const VERSE = /\{scripture\d*_text\}/
const REFERENCE = /\{scripture\d*_(reference\w*|name)\}/
const REFERENCE_VALUE = /^scripture\d*_(reference\w*|name)$/

/** What a box of a template is for, null if it's for something else. */
export function getTemplatePart(item: Item, items: Item[]): ScripturePart | null {
    if (!isTextItem(item)) return null

    const text = getItemText(item)
    if (VERSE.test(text)) return "verse"
    if (REFERENCE.test(text)) return "reference"
    if (items.some((a) => isTextItem(a) && getItemText(a).includes("{scripture"))) return null

    // a template that is not made for scripture gets the verses in its text boxes, and the reference in the one after them
    const boxes = items.filter((a) => isTextItem(a) && !getItemText(a).includes("{"))
    const index = boxes.indexOf(item)
    if (index < 0) return null
    return index > 0 && index === boxes.length - 1 ? "reference" : "verse"
}

/** The same for a box in a show, where the words are already filled in. */
export function getShowPart(item: Item, slide: Slide): ScripturePart | null {
    if (!isTextItem(item)) return null
    if (item.lines!.some((line) => line.text?.some((text) => text.sourceDynamicKey?.includes("_text")))) return "verse"

    // only verses are marked, but the slide remembers what its reference is
    const text = getItemText(item)
    const isReference = Object.entries(slide.customDynamicValues || {}).some(([key, value]) => REFERENCE_VALUE.test(key) && typeof value === "string" && !!value.trim() && text.includes(value.trim()))
    return isReference ? "reference" : null
}

// TEXT

/** Changes the text of all verses, or of all references. Moving a slider is one step to undo. Returns false if nothing could be changed. */
export function changeScriptureText(part: ScripturePart, change: ToolChange | TextChange, defaultStyle = "") {
    const isTool = "id" in change
    const key = ["scripture_text", part, ...(isTool ? [change.id, change.key || "", change.valueIndex ?? ""] : ["text", change.key])].join("_")

    return changeScripture({
        isLatest: startChoice(key),
        changeTemplate: ({ items }: Template) => {
            const parts = items.map((item) => getTemplatePart(item, items))
            return parts.includes(part) ? { items: items.map((item, i) => (parts[i] === part ? changeBox(item, change, defaultStyle) : item)) } : null
        },
        changeShow: (show, showId, templateIds) => changeShowText(show, showId, templateIds, part, (item) => changeBox(item, change, defaultStyle)),
        // the others are buttons, where each press is a step
        override: isTool ? key : "",
        sharedMessage: "toast.text_shared_template"
    })
}

function changeShowText(show: Show, showId: string, templateIds: string[], part: ScripturePart, change: (item: Item) => Item) {
    if (!canChangeShow(show)) return null

    let isChanged = false
    const slides = clone(show.slides)
    Object.entries(slides).forEach(([id, slide]) => {
        if (!slide?.items || isSlideLocked(showId, id)) return
        const parts = slide.items.map((item) => getShowPart(item, slide))
        if (!parts.includes(part)) return

        isChanged = true
        slide.items = slide.items.map((item, i) => (parts[i] === part ? change(item) : item))
        // another template would change the text back the next time the show is opened
        if (slide.settings?.template && !templateIds.includes(slide.settings.template)) delete slide.settings.template
    })
    if (!isChanged) return null

    const template = show.settings?.template || null
    return { slides, settings: { template: template && templateIds.includes(template) ? template : null } }
}

/** Verse numbers and the words of Jesus have their own color, and the numbers their own size. */
function changeBox(item: Item, change: ToolChange | TextChange, defaultStyle: string): Item {
    const isTool = "id" in change
    const changed = isTool ? changeItemWithTool(item, change, defaultStyle) : changeTextItem(item, change)
    // it's measured again
    delete changed.autoFontSize
    if ((isTool && change.id !== "style") || (change.key !== "color" && change.key !== "font-size")) return changed

    changed.lines?.forEach((line, i) =>
        line.text?.forEach((text, j) => {
            const isNumber = /^\s*\{scripture\d*_number\}\s*$/.test(text.value) || (!!text.customType?.includes("disableTemplate") && !text.sourceDynamicKey)
            const isColored = change.key === "color" && !!text.customType?.includes("disableTemplate")
            if (isNumber || isColored) text.style = item.lines![i].text[j].style
        })
    )
    return changed
}

/** The box the tools show the values of. */
export function getScriptureText(part: ScripturePart): Item | null {
    const items = get(templates)[getScriptureTemplateId()]?.items || []
    return items.find((item) => getTemplatePart(item, items) === part) || null
}

// TEMPLATE

/** Why a template was not chosen: the style of the only output has its own, it's for another number of Bibles, or it may not be used. */
export type NotChosen = "output" | "count" | "locked"

/** Used by all scripture from now on, and by the scripture in the open service. Returns why not, or nothing when it was chosen. */
export async function setScriptureTemplate(templateId: string): Promise<NotChosen | ""> {
    const reason = getReason(templateId)
    if (reason) return reason

    const isLatest = startChoice("scripture_template")
    const openIds = getOpenShowIds()
    await loadAll(openIds)
    if (!isLatest()) return ""

    const showIds = openIds.filter((id) => {
        const show = get(showsCache)[id]
        // the template of a category is always used instead
        return show?.reference?.type === "scripture" && canChangeShow(show) && !get(categories)[show.category || ""]?.template
    })
    history({ id: "BACKGROUNDS", newData: { templates: {}, shows: {}, scriptureTemplate: templateId, showIds }, location: { page: "none" } })
    return ""
}

function getReason(templateId: string): NotChosen | "" {
    const bibleId = get(drawerTabsData).scripture?.activeSubTab || ""
    const bibleCount = get(scriptures)[bibleId]?.collection?.versions?.length || 1

    const style = getAllNormalOutputs().length === 1 ? get(styles)[getFirstActiveOutput()?.style || ""] : null
    if (style?.templateScripture || (bibleCount > 1 && style?.[`templateScripture_${bibleCount}`])) return "output"

    // the same as in "checkTemplate" of the options, which would choose the other one again
    const isDefault = templateId.includes("scripture") && !templateId.includes("LT")
    const defaultId = get(templates)[`scripture_${bibleCount}`] ? `scripture_${bibleCount}` : "scripture"
    if (isDefault && templateId !== defaultId) return "count"

    return canChangeTemplate(templateId) ? "" : "locked"
}
