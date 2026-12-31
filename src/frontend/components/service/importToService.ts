import { get } from "svelte/store"
import { uid } from "uid"
import { Main, type ServiceImport } from "../../../types/IPC/Main"
import { addToProject } from "../../converters/project"
import { sendMain } from "../../IPC/main"
import { activePopup, activeProject, editingProjectTemplate, popupData } from "../../stores"
import { audioExtensions, imageExtensions, videoExtensions } from "../../values/extensions"
import { powerPointExtensions, splitPowerPointFiles } from "../main/popups/powerPointFiles"

// Bring files into the open service, from Import or dropped on the list

const itemExtensions = [...imageExtensions, ...videoExtensions, ...audioExtensions, "pdf"]
const presentationFileExtensions = ["key"]
const textExtensions = ["txt"]
// not "pro": ProPresenter uses it too
const chordProExtensions = ["cho", "crd", "chopro", "chordpro", "chord", "onsong"]

export const serviceExtensions = [...itemExtensions, ...powerPointExtensions, ...presentationFileExtensions, ...textExtensions, ...chordProExtensions]

const getEnding = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase()

export function sortServiceFiles(paths: string[]) {
    const ofKind = (extensions: string[]) => paths.filter((path) => extensions.includes(getEnding(path)))
    return {
        items: ofKind(itemExtensions),
        powerPoints: splitPowerPointFiles(paths).powerPoints,
        presentations: ofKind(presentationFileExtensions),
        texts: ofKind(textExtensions),
        chordPro: ofKind(chordProExtensions),
        // both kinds of song files, in the order they were chosen
        songs: ofKind([...textExtensions, ...chordProExtensions]),
        others: paths.filter((path) => !serviceExtensions.includes(getEnding(path)))
    }
}

/** The service, or service template, that is open now. */
export function openService(): ServiceImport {
    const template = get(editingProjectTemplate)
    return template ? { id: template, template: true } : { id: get(activeProject) || undefined }
}

export function isOpenService(service: ServiceImport) {
    const open = openService()
    return open.id === service.id && !!open.template === !!service.template
}

export function importToService(paths: string[], index?: number) {
    const sorted = sortServiceFiles(paths)
    if (sorted.items.length) addToProject(null, sorted.items, index)
    importDocuments(sorted, index === undefined ? undefined : index + sorted.items.length)
}

/** The files that are converted, or asked about. */
export function importDocuments(sorted: ReturnType<typeof sortServiceFiles>, index?: number) {
    const { powerPoints, presentations, songs } = sorted
    const files = [...presentations, ...songs]
    // remembered now, as another one can be open when they are ready
    const service = { ...openService(), index }

    if (!powerPoints.length) {
        importInOrder(files, service)
        return
    }

    // there is one pop-up at a time, so the other files wait until the question is closed
    popupData.set({ paths: powerPoints, service, songs: files })
    activePopup.set("import_powerpoint")
}

const getImportId = (path: string) => (presentationFileExtensions.includes(getEnding(path)) ? "powerpoint" : textExtensions.includes(getEnding(path)) ? "txt" : "chordpro")

/**
 * One import for each run of the same kind, the next one when the last is in the service, so the files keep their order.
 * "after" is what has to arrive first, and resolves with how many that became.
 */
export async function importInOrder(paths: string[], service: ServiceImport, after?: Promise<number>) {
    const runs: { id: string; paths: string[] }[] = []
    paths.forEach((path) => {
        const id = getImportId(path)
        if (runs[runs.length - 1]?.id === id) runs[runs.length - 1].paths.push(path)
        else runs.push({ id, paths: [path] })
    })

    let place = service.index
    const before = after ? await after : 0
    if (place !== undefined) place += before

    for (let i = 0; i < runs.length; i++) {
        const run = i < runs.length - 1 ? uid() : undefined
        const ended = run ? whenImportEnded(run) : null
        sendMain(Main.IMPORT_FILES, { ...runs[i], service: { ...service, index: place, run } })
        if (!ended) continue

        const added = await ended
        if (place !== undefined) place += added
    }
}

const waiting = new Map<string, (added: number) => void>()

/** Resolves when the import with this "run" has ended, with how many songs or presentations came of it. */
export function whenImportEnded(run: string) {
    return new Promise<number>((resolve) => waiting.set(run, resolve))
}

export function importEnded(run: string, added: number) {
    waiting.get(run)?.(added)
    waiting.delete(run)
}
