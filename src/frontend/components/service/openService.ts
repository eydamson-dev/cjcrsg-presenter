import { derived, get } from "svelte/store"
import type { Folders, ProjectShowRef } from "../../../types/Projects"
import { activeProfile, activeProject, activeShow, editingProjectTemplate, folders, profiles, projects, projectTemplates, projectView, showRecentlyUsedProjects } from "../../stores"
import { getAccess } from "../../utils/profile"
import { history } from "../helpers/history"

/** The service (or service template) with its items open on the left. */
export const openService = derived([activeProject, projects, editingProjectTemplate, projectTemplates, projectView, showRecentlyUsedProjects, folders, activeProfile, profiles], ([projectId, allProjects, templateId, allTemplates, isList, isRecentlyUsed, allFolders]) => {
    const isTemplate = !!templateId
    const id = templateId || projectId
    const service = id ? (isTemplate ? allTemplates : allProjects)[id] : null
    if (!id || !service || isList || isRecentlyUsed) return null

    return { id, name: service.name, itemCount: service.shows?.length || 0, isTemplate, isReadOnly: !canChangeServices(isTemplate ? "/" : service.parent, allFolders) }
})

/** If something can be added to the end of the open service. */
export const canAddToService = derived(openService, (service) => !!service && !service.isReadOnly)

/** If the active profile can change the services in this folder. */
export function canChangeServices(folderId = "/", allFolders: Folders = get(folders)) {
    const access = getAccess("projects")
    if (access.global === "read") return false

    // the access of a folder also applies to the folders in it
    const checked: string[] = []
    let id = folderId
    while (allFolders[id] && !checked.includes(id)) {
        if (access[id] === "read" || access[id] === "none") return false
        checked.push(id)
        id = allFolders[id].parent
    }

    return true
}

/** Adds a song, presentation, picture or something else to the end of the open service. What is open and on the screen stays the same. */
export function addToOpenService(item: ProjectShowRef) {
    const service = get(openService)
    if (!service || service.isReadOnly) return false

    const items = get(service.isTemplate ? projectTemplates : projects)[service.id].shows || []
    history({ id: "UPDATE", newData: { key: "shows", data: [...items, item] }, oldData: { id: service.id }, location: { page: "show", id: service.isTemplate ? "project_template" : "project_ref" } })

    // it was open from the library, but now it has a place in the service
    const active = get(activeShow)
    if (active?.id === item.id && active.index === undefined) activeShow.set({ ...active, index: items.length })

    return true
}

/** Takes a song or presentation out of the open service, only from its last place. */
export function removeFromOpenService(id: string) {
    const service = get(openService)
    if (!service || service.isReadOnly) return false

    const items = get(service.isTemplate ? projectTemplates : projects)[service.id].shows || []
    const index = items.map((a) => a.id === id && (a.type || "show") === "show").lastIndexOf(true)
    if (index < 0) return false

    history({ id: "UPDATE", newData: { key: "shows", data: items.filter((_a, i) => i !== index) }, oldData: { id: service.id }, location: { page: "show", id: service.isTemplate ? "project_template" : "project_key" } })

    const active = get(activeShow)
    if (active?.index === index) {
        const { index: _removed, ...rest } = active
        activeShow.set(rest)
    } else if (active?.index !== undefined && active.index > index) activeShow.set({ ...active, index: active.index - 1 })

    return true
}
