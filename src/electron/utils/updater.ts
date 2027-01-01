import { app } from "electron"
import { autoUpdater, CancellationToken, type ProgressInfo } from "electron-updater"
import path from "path"
import { ToMain, type UpdateState } from "../../types/IPC/ToMain"
import { sendToMain } from "../IPC/main"

const PROGRESS_INTERVAL = 250

// "isTold" is true when the window knows about it. One that started by itself is not told before there is something to download.
interface Download {
    token: CancellationToken
    isTold: boolean
}

let current: Download | null = null
let lastEnded: Promise<void> = Promise.resolve()
let lastProgress = 0
let ready: { version: string; file: string } | null = null

// only an installed app can be updated, a copy that is built from the code can not
export function canUpdate() {
    return app.isPackaged
}

let isPrepared = false
function getUpdater() {
    // it is made when it is first read, and that fails in a copy that is not installed
    const updater = autoUpdater
    if (isPrepared) return updater
    isPrepared = true

    updater.autoDownload = false
    updater.on("download-progress", showProgress)
    return updater
}

function tell(state: UpdateState) {
    sendToMain(ToMain.UPDATE_STATE, state)
}

function showProgress({ transferred, total }: ProgressInfo) {
    if (!current || Date.now() - lastProgress < PROGRESS_INTERVAL) return
    lastProgress = Date.now()

    tell({ state: "downloading", done: transferred, total })
}

function tellStarted(download: Download) {
    if (download.isTold) return
    download.isTold = true
    tell({ state: "downloading", done: 0, total: 0 })
}

// "isAsked" is false when the app does it by itself
export async function downloadUpdate(isAsked = true) {
    if (!canUpdate()) return

    if (ready) {
        if (isAsked) tell({ state: "ready", version: ready.version })
        return
    }
    if (current) {
        if (isAsked) tellStarted(current)
        return
    }

    const download: Download = { token: new CancellationToken(), isTold: false }
    current = download
    if (isAsked) tellStarted(download)

    // one that was stopped can still be removing its file
    lastEnded = lastEnded.then(() => startDownload(download))
    await lastEnded
}

async function startDownload(download: Download) {
    const { token } = download
    if (token.cancelled) return

    try {
        const updater = getUpdater()
        updater.autoInstallOnAppQuit = true

        const found = await updater.checkForUpdates()
        if (token.cancelled) return
        if (!found?.isUpdateAvailable) {
            // nothing new is normal, but not when the window has just offered a version
            if (download.isTold) throw new Error("No update to download")
            current = null
            return
        }

        tellStarted(download)
        const [file] = await updater.downloadUpdate(token)
        if (token.cancelled) {
            // stopped when the file was just complete
            updater.autoInstallOnAppQuit = false
            return
        }

        current = null
        ready = { version: found.updateInfo.version, file }
        tell({ state: "ready", version: ready.version })
    } catch (err) {
        if (token.cancelled) return

        console.error("Update error:", err)
        current = null
        if (download.isTold) tell({ state: "failed" })
    }
}

export function stopDownload() {
    if (!current) return

    const { token } = current
    current = null
    token.cancel()
    tell({ state: "stopped" })
}

// this closes the app, so everything else has to be closed before
export function installAndRestart() {
    if (!canUpdate() || !ready) return app.quit()

    const updater = getUpdater()
    // it would try once more on quit when it fails here, and ask for the password again
    updater.autoInstallOnAppQuit = false

    if (process.platform !== "linux") return updater.quitAndInstall(true, true)

    // The updater would start the new app before this one is closed, and without its arguments.
    if (process.env.APPIMAGE) app.relaunch({ execPath: getNewAppImage(process.env.APPIMAGE, ready.file), args: process.argv.slice(1) })
    else app.relaunch()
    updater.quitAndInstall(true, false)
}

// the updater gives the file the new name when there is a version in the old one
function getNewAppImage(oldFile: string, downloadedFile: string) {
    if (!/\d+\.\d+\.\d+/.test(path.basename(oldFile))) return oldFile
    return path.join(path.dirname(oldFile), path.basename(downloadedFile))
}
