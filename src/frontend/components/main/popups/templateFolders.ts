import type { Template, Templates } from "../../../../types/Show"
import type { Categories } from "../../../../types/Tabs"
import { formatSearch } from "../../../utils/search"
import { keysToID, sortByName, sortObject } from "../../helpers/array"
import type { ItemKind } from "../../library/kinds"

// The folders of the Templates tab. The window that chooses a template has the same ones.

export type ListedTemplate = Template & { id: string }
export type TemplateFolder = { id: string; label: string; icon: string; count: number; isOwn: boolean }
export type TemplateFolders = { all: TemplateFolder; unlabeled: TemplateFolder; own: TemplateFolder[]; archived: TemplateFolder[] }

type Access = { [key: string]: string }

const SCRIPTURE = "scripture"
/** The built-in templates that are for a number of Bibles. */
const COUNTED_IDS = ["scripture", "scripture_2", "scripture_3", "scripture_4", "scriptureLT", "scriptureLT_2"]

/** The templates that can be shown, by name. */
export function getListedTemplates(templates: Templates, access: Access = {}, hideIds: string[] = []): ListedTemplate[] {
    const listed = keysToID(templates).filter((a) => a.settings?.mode !== "text" && access[a.category || ""] !== "none" && !hideIds.includes(a.id))
    return sortByName(listed as ListedTemplate[])
}

/** Only the built-in scripture templates for the right number of Bibles: "" for one, "_2" for two. */
export function trimScriptureTemplates(list: ListedTemplate[], bibleCount: string) {
    const kept = [`scripture${bibleCount}`, `scriptureLT${bibleCount}`]
    return list.filter((a) => a.category !== SCRIPTURE || !COUNTED_IDS.includes(a.id) || kept.includes(a.id))
}

const isUnlabeled = (template: ListedTemplate, categories: Categories) => !template.category || !categories[template.category]

export function getFolderTemplates(list: ListedTemplate[], folderId: string, categories: Categories) {
    if (folderId === "all") return list.filter((a) => !categories[a.category || ""]?.isArchive)
    if (folderId === "unlabeled") return list.filter((a) => isUnlabeled(a, categories))
    return list.filter((a) => a.category === folderId)
}

export function getTemplateFolders(list: ListedTemplate[], categories: Categories, access: Access = {}): TemplateFolders {
    const getFolder = (id: string, label: string, icon: string, isOwn = false): TemplateFolder => ({ id, label, icon, isOwn, count: getFolderTemplates(list, id, categories).length })

    const visible = keysToID(categories).filter((a) => access[a.id] !== "none")
    const getOwn = (isArchive: boolean) =>
        sortObject(
            visible.filter((a) => !!a.isArchive === isArchive),
            "name"
        ).map((a) => getFolder(a.id, a.name, a.icon || "", true))

    return { all: getFolder("all", "category.all", "all"), unlabeled: getFolder("unlabeled", "category.unlabeled", "noIcon"), own: getOwn(false), archived: getOwn(true) }
}

/** The folder the window opens at. "id" is what the template is for, and "kind" is of the open item. */
export function getFirstFolder(opened: { id?: string; kind?: ItemKind; active?: string }, list: ListedTemplate[], categories: Categories) {
    const folderId = opened.id?.startsWith(SCRIPTURE) ? SCRIPTURE : opened.kind || getFolderOf(opened.active, list, categories)

    const exists = folderId === "unlabeled" || !!categories[folderId]
    return exists && getFolderTemplates(list, folderId, categories).length ? folderId : "all"
}

function getFolderOf(templateId: string | undefined, list: ListedTemplate[], categories: Categories) {
    const template = list.find((a) => a.id === templateId)
    if (!template) return "all"
    return isUnlabeled(template, categories) ? "unlabeled" : template.category!
}

/** Looks in all folders, also the archived ones. */
export function searchTemplates(list: ListedTemplate[], searchValue: string) {
    const word = formatSearch(searchValue).trim()
    return word ? list.filter((a) => formatSearch(a.name).includes(word)) : list
}
