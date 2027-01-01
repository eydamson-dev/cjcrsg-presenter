import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { UpdateState } from "../../types/IPC/ToMain"
import { requestMain } from "../IPC/main"
import { activePopup, alertUpdates, popupData, updateState } from "./../stores"

interface UpdateData {
    latestVersion: string
    changelog: string
    hasUpdate: boolean
}

interface Release {
    tag_name: string
    draft: boolean
    prerelease: boolean
    body?: string | null
}

function readVersion(version: string) {
    const parts = /^v?(\d+)\.(\d+)\.(\d+)(?:-([\w.-]+))?/.exec(version || "")
    if (!parts) return null
    return { numbers: parts.slice(1, 4).map(Number), beta: parts[4]?.split(".") || [] }
}

function compareBetas(a: string[], b: string[]) {
    // the version itself is higher than its betas
    if (!a.length || !b.length) return b.length - a.length

    for (let i = 0; i < Math.min(a.length, b.length); i++) {
        if (a[i] !== b[i]) return a[i].localeCompare(b[i], "en", { numeric: true })
    }
    return a.length - b.length
}

// false when one of them is not a version
export function isNewer(version: string, other: string) {
    const a = readVersion(version)
    const b = readVersion(other)
    if (!a || !b) return false

    const different = a.numbers.findIndex((number, i) => number !== b.numbers[i])
    if (different >= 0) return a.numbers[different] > b.numbers[different]
    return compareBetas(a.beta, b.beta) > 0
}

export function getNewest(releases: Release[], currentVersion: string): Release | null {
    const includeBeta = currentVersion.includes("-beta")
    const offered = releases.filter((a) => !a.draft && readVersion(a.tag_name) && (includeBeta || !a.prerelease))
    return offered.reduce<Release | null>((newest, a) => (!newest || isNewer(a.tag_name, newest.tag_name) ? a : newest), null)
}

export function readNotes(body: string) {
    return (body || "")
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .map((line) => {
            const bullet = line.startsWith("- ")
            return { text: (bullet ? line.slice(2) : line).trim(), bullet }
        })
}

export async function getUpdateData(currentVersion: string): Promise<UpdateData> {
    const response = await fetch("https://api.github.com/repos/eydamson-dev/cjcrsg-presenter/releases", { signal: AbortSignal.timeout(15_000) })
    const newest = getNewest(await response.json(), currentVersion)
    const latestVersion = newest?.tag_name.replace(/^v/, "") || ""

    return {
        latestVersion,
        changelog: newest?.body || "",
        hasUpdate: isNewer(latestVersion, currentVersion)
    }
}

export async function checkForUpdates(currentVersion: string) {
    if (get(alertUpdates) === false) return

    try {
        if (!(await requestMain(Main.CAN_UPDATE))) return

        const { latestVersion, changelog, hasUpdate } = await getUpdateData(currentVersion)
        if (!hasUpdate || get(activePopup) !== null) return
        // it was downloaded meanwhile, and that has its own window
        if (get(updateState)?.state === "ready") return

        popupData.set({ changelog, latestVersion })
        activePopup.set("new_update")
    } catch (error) {
        console.warn(error)
    }
}

let stopWaiting: (() => void) | null = null
export function receiveUpdateState(state: UpdateState) {
    updateState.set(state)

    stopWaiting?.()
    if (state.state === "ready") stopWaiting = openWhenFree(state.version)
}

// Opens the window when no other one is open. "Updates" shows that it is ready by itself.
// One pop-up can open the next, so it has to stay closed for a moment.
function openWhenFree(latestVersion: string) {
    let timeout: NodeJS.Timeout | undefined

    const unsubscribe = activePopup.subscribe((popup) => {
        clearTimeout(timeout)
        // the first call is before "unsubscribe" exists
        if (popup === "new_update" || popup === "update_manager") timeout = setTimeout(stop)
        else if (popup === null) timeout = setTimeout(open, 500)
    })

    function open() {
        stop()
        popupData.set({ latestVersion, changelog: "" })
        activePopup.set("new_update")
    }

    function stop() {
        clearTimeout(timeout)
        unsubscribe()
        stopWaiting = null
    }

    return stop
}
