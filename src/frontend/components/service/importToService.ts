import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import { addToProject } from "../../converters/project"
import { sendMain } from "../../IPC/main"
import { activePopup, activeProject, editingProjectTemplate, popupData, projects, projectTemplates } from "../../stores"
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

export function importToService(paths: string[], index?: number) {
    const sorted = sortServiceFiles(paths)
    if (sorted.items.length) addToProject(null, sorted.items, index)
    importDocuments(sorted, index === undefined ? undefined : index + sorted.items.length)
}

/** The files that are converted, or asked about. */
export function importDocuments(sorted: ReturnType<typeof sortServiceFiles>, index?: number) {
    const { powerPoints, presentations, songs } = sorted
    const files = [...presentations, ...songs]

    if (!powerPoints.length) {
        importInOrder(files, index)
        return
    }

    // there is one pop-up at a time, so the other files wait until the question is closed
    popupData.set({ paths: powerPoints, index, songs: files })
    activePopup.set("import_powerpoint")
}

const getImportId = (path: string) => (presentationFileExtensions.includes(getEnding(path)) ? "powerpoint" : textExtensions.includes(getEnding(path)) ? "txt" : "chordpro")

/** One import for each run of the same kind, the next one when the last is in the service, so the files keep their order. */
export async function importInOrder(paths: string[], index?: number, after?: Promise<void>) {
    const runs: { id: string; paths: string[] }[] = []
    paths.forEach((path) => {
        const id = getImportId(path)
        if (runs[runs.length - 1]?.id === id) runs[runs.length - 1].paths.push(path)
        else runs.push({ id, paths: [path] })
    })

    if (after) await after

    let place = index
    for (let i = 0; i < runs.length; i++) {
        const added = i < runs.length - 1 ? whenShowsAdded(runs[i].paths.length) : null
        sendMain(Main.IMPORT_FILES, { ...runs[i], service: { index: place } })
        if (added) await added
        if (place !== undefined) place += runs[i].paths.length
    }
}

/** Resolves when this many more songs or presentations are in the open service. */
export function whenShowsAdded(count: number) {
    const isTemplate = !!get(editingProjectTemplate)
    const store = isTemplate ? projectTemplates : projects
    const id = get(isTemplate ? editingProjectTemplate : activeProject) || ""

    const countShows = () => (get(store)[id]?.shows || []).filter((a) => !a.type || a.type === "show").length
    const target = countShows() + count

    return new Promise<void>((resolve) => {
        let unsubscribe: (() => void) | null = null
        const done = () => {
            clearTimeout(timeout)
            unsubscribe?.()
            resolve()
        }
        // a file that can't be read never arrives
        const timeout = setTimeout(done, 30000)
        if (!get(store)[id]) return done()
        unsubscribe = store.subscribe(() => {
            if (countShows() >= target) done()
        })
    })
}
