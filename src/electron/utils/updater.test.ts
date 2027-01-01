import type * as ChildProcess from "child_process"
import { EventEmitter } from "events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
    // exitApp() gets the servers with "require", and vi.mock does not reach that
    const nodeModule = (process as any).getBuiltinModule("module")
    const load = nodeModule._load
    nodeModule._load = (request: string, ...rest: any[]) => (request === "../servers" ? { closeServers: () => mocks.calls.push("closeServers") } : load(request, ...rest))

    const mocks = { gone: [] as string[], calls: [] as any[], sent: [] as any[], updater: null as any, reads: 0, isPackaged: true, closeWindows: () => Promise.resolve() }
    return mocks
})

vi.mock("fs", () => ({ existsSync: (file: string) => !mocks.gone.includes(file) }))
vi.mock("child_process", () => ({
    spawn: (...options: any[]) => {
        mocks.calls.push(["spawn", ...options])
        return { on: () => {}, unref: () => mocks.calls.push("unref") }
    }
}))
vi.mock("electron", () => ({
    app: {
        get isPackaged() {
            return mocks.isPackaged
        },
        quit: () => mocks.calls.push("quit"),
        exit: () => mocks.calls.push("exit"),
        relaunch: (options?: any) => mocks.calls.push(options ? ["relaunch", options] : "relaunch")
    },
    ipcMain: { removeAllListeners: () => {} },
    powerSaveBlocker: { stop: () => {} }
}))
vi.mock("electron-updater", () => ({
    get autoUpdater() {
        mocks.reads++
        return mocks.updater
    },
    CancellationToken: class {
        cancelled = false
        onCancel: () => void = () => {}
        cancel() {
            this.cancelled = true
            this.onCancel()
        }
    }
}))
vi.mock("..", () => ({ mainWindow: { removeAllListeners: () => {}, close: () => {} }, powerSaveBlockerId: null, resetMainWindow: () => {} }))
vi.mock("../IPC/main", () => ({
    sendToMain: (_: string, value: any) => mocks.sent.push(value),
    sendMain: (id: string, value: any) => mocks.calls.push([id, value])
}))
vi.mock("../capture/StreamReceiverHost", () => ({ StreamReceiverHost: { stop: () => {} } }))
vi.mock("../ndi/NdiReceiver", () => ({ NdiReceiver: { stopReceiversNDI: () => {} } }))
vi.mock("../output/OutputHelper", () => ({ OutputHelper: { Lifecycle: { closeAllOutputs: () => mocks.closeWindows() } } }))
vi.mock("../streaming/RtmpStreamer", () => ({ RtmpStreamer: { stopAll: () => {} } }))
vi.mock("./api", () => ({ stopApiListener: () => {} }))
vi.mock("./midi", () => ({ stopMidi: () => mocks.calls.push("stopMidi") }))
vi.mock("../ai/stt/SpeechToTextManager", () => ({ SpeechToText: { stop: () => {} } }))
vi.mock("../audio/nowPlaying", () => ({ unsetPlayingAudio: () => {} }))

class PretendedUpdater extends EventEmitter {
    autoDownload = true
    autoInstallOnAppQuit = false
    found: any = { isUpdateAvailable: true, updateInfo: { version: "1.7.0" } }
    checks = 0
    downloads: { resolve: (files: string[]) => void; reject: (err: Error) => void }[] = []

    async checkForUpdates() {
        this.checks++
        return this.found
    }
    downloadUpdate(token: any) {
        return new Promise<string[]>((resolve, reject) => {
            this.downloads.push({ resolve, reject })
            token.onCancel = () => reject(new Error("cancelled"))
        })
    }
    progress(transferred: number) {
        this.emit("download-progress", { transferred, total: 150 })
    }
    install = () => {}
    quitAndInstall(...options: boolean[]) {
        mocks.calls.push(["quitAndInstall", ...options])
        this.install()
    }
}

const FILE = "/cache/CJCRSG-Presenter-1.7.0-x86_64.AppImage"
const OLD = "/opt/CJCRSG-Presenter-1.6.9-x86_64.AppImage"
const NEW = "/opt/CJCRSG-Presenter-1.7.0-x86_64.AppImage"
const STARTED = { state: "downloading", done: 0, total: 0 }
const READY = { state: "ready", version: "1.7.0" }

let updater: PretendedUpdater
let app: typeof import("./updater") & typeof import("./close")
const settle = () => vi.advanceTimersByTimeAsync(0)
const names = () => mocks.calls.map((a) => (Array.isArray(a) ? a[0] : a))

function setPlatform(platform: string, appImage?: string) {
    vi.stubGlobal("process", Object.create(process, { platform: { value: platform }, argv: { value: ["/mount/app", "--no-sandbox", "--ozone-platform=x11"] } }))
    vi.stubEnv("APPIMAGE", appImage as any)
}

async function getReady() {
    app.downloadUpdate()
    await settle()
    updater.downloads.at(-1)!.resolve([FILE])
    await settle()
}

beforeEach(async () => {
    vi.useFakeTimers()
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.spyOn(console, "info").mockImplementation(() => {})
    Object.assign(mocks, { gone: [], calls: [], sent: [], reads: 0, isPackaged: true, closeWindows: () => Promise.resolve() })
    mocks.updater = updater = new PretendedUpdater()
    vi.resetModules()
    app = { ...(await import("./updater")), ...(await import("./close")) }
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
})

describe("the download", () => {
    it("tells its states in their order, at most four times a second", async () => {
        app.downloadUpdate()
        await settle()
        expect(updater.autoDownload).toBe(false)
        expect(updater.autoInstallOnAppQuit).toBe(true)

        updater.progress(10)
        updater.progress(20)
        vi.advanceTimersByTime(250)
        updater.progress(93)
        updater.downloads[0].resolve([FILE])
        await settle()

        expect(mocks.sent).toEqual([STARTED, { state: "downloading", done: 10, total: 150 }, { state: "downloading", done: 93, total: 150 }, READY])
        expect(mocks.calls).toEqual([])
    })

    it("does nothing on a second press", async () => {
        app.downloadUpdate()
        app.downloadUpdate()
        await settle()
        app.downloadUpdate()
        await settle()
        expect(updater.checks).toBe(1)
        expect(updater.downloads).toHaveLength(1)
        expect(mocks.sent).toEqual([STARTED])
    })

    it("stops, and can start again at once", async () => {
        app.downloadUpdate()
        await settle()
        app.stopDownload()
        app.downloadUpdate()
        await settle()
        updater.downloads[1].resolve([FILE])
        await settle()
        expect(mocks.sent).toEqual([STARTED, { state: "stopped" }, STARTED, READY])
    })

    it("stops before the download itself begins", async () => {
        app.downloadUpdate()
        app.stopDownload()
        await settle()
        expect(updater.downloads).toHaveLength(0)
        expect(mocks.sent).toEqual([STARTED, { state: "stopped" }])
    })

    it("does not install a file that was complete when it was stopped", async () => {
        app.downloadUpdate()
        await settle()
        updater.downloads[0].resolve([FILE])
        app.stopDownload()
        await settle()
        expect(mocks.sent.at(-1)).toEqual({ state: "stopped" })
        expect(updater.autoInstallOnAppQuit).toBe(false)
    })

    it("says that it failed, and can try again", async () => {
        app.downloadUpdate()
        await settle()
        updater.downloads[0].reject(new Error("no internet"))
        await settle()
        expect(mocks.sent).toEqual([STARTED, { state: "failed" }])
        expect(console.error).toHaveBeenCalled()

        await getReady()
        expect(mocks.sent.at(-1)).toEqual(READY)
    })

    it("fails when the offered version is not there", async () => {
        updater.found = { isUpdateAvailable: false }
        await app.downloadUpdate()
        expect(mocks.sent).toEqual([STARTED, { state: "failed" }])
    })

    it("is silent by itself when there is nothing new or no internet", async () => {
        updater.found = { isUpdateAvailable: false }
        await app.downloadUpdate(false)
        updater.checkForUpdates = () => Promise.reject(new Error("no internet"))
        await app.downloadUpdate(false)
        expect(mocks.sent).toEqual([])
    })

    it("does not tell again by itself that it is ready", async () => {
        await getReady()
        mocks.sent = []
        await app.downloadUpdate(false)
        expect(mocks.sent).toEqual([])
        await app.downloadUpdate()
        expect(mocks.sent).toEqual([READY])
    })

    it("never reads the updater in a copy that is not installed", async () => {
        mocks.isPackaged = false
        await app.downloadUpdate()
        app.stopDownload()
        app.installAndRestart()
        expect(app.canUpdate()).toBe(false)
        expect(mocks.reads).toBe(0)
        expect(mocks.sent).toEqual([])
        expect(mocks.calls).toEqual(["quit"])
    })
})

describe("closing the app", () => {
    it("installs nothing without the restart call", async () => {
        setPlatform("linux", "/home/me/App.AppImage")
        await getReady()
        await app.exitApp()
        expect(names()).toEqual(["closeServers", "stopMidi", "quit"])
        // the updater does it on quit
        expect(updater.autoInstallOnAppQuit).toBe(true)
    })

    it("saves first, and installs when everything is closed", async () => {
        setPlatform("win32")
        await getReady()
        app.saveAndRestart()
        expect(mocks.calls).toEqual([["CLOSE", "restart"]])
        expect(app.isRestarting()).toBe(true)

        await app.exitApp()
        expect(mocks.calls.slice(1)).toEqual(["closeServers", "stopMidi", ["quitAndInstall", true, true]])
        vi.advanceTimersByTime(1200)
        expect(mocks.calls.at(-1)).toBe("exit")
    })

    it("installs also when an output does not close", async () => {
        setPlatform("win32")
        mocks.closeWindows = () => Promise.reject(new Error("output"))
        await getReady()
        app.saveAndRestart()
        await app.exitApp()
        expect(names()).toContain("quitAndInstall")
    })

    it("forgets the restart when closing was stopped", async () => {
        setPlatform("linux", "/home/me/App.AppImage")
        await getReady()
        app.saveAndRestart()
        app.forgetRestart()
        expect(app.isRestarting()).toBe(false)
        await app.exitApp()
        expect(names()).toEqual(["CLOSE", "closeServers", "stopMidi", "quit"])
    })

    // what the waiter gets: the script, its name, the process to wait for, the file and its arguments
    const waiter = (): string[] => mocks.calls.find((a) => a[0] === "spawn")[2].slice(1)
    const opened = () => waiter()[3]

    it("opens the AppImage again with its arguments, when this process has ended", async () => {
        setPlatform("linux", "/home/me/App.AppImage")
        await getReady()
        app.installAndRestart()
        expect(mocks.calls).toEqual([["quitAndInstall", true, false], ["spawn", "/bin/sh", ["-c", expect.any(String), "sh", String(process.pid), "/home/me/App.AppImage", "--no-sandbox", "--ozone-platform=x11"], { detached: true, stdio: "ignore" }], "unref"])
        expect(waiter()[0]).toContain('while kill -0 "$1"')
        expect(updater.autoInstallOnAppQuit).toBe(false)
    })

    it.skipIf(process.platform === "win32")("keeps spaces and quotes in the file and the arguments", async () => {
        setPlatform("linux", "/home/me/App.AppImage")
        await getReady()
        app.installAndRestart()

        const { spawnSync } = await vi.importActual<typeof ChildProcess>("child_process")
        const ended = String(spawnSync("/bin/sh", ["-c", ":"]).pid)
        const values = ['it\'s my "app"', "$HOME; `id`", ""]
        const print = 'printf "[%s]" "$0" "$@"'
        const result = spawnSync("/bin/sh", ["-c", waiter()[0], "sh", ended, "/bin/sh", "-c", print, ...values], { encoding: "utf8", timeout: 4000 })
        expect(result.stdout).toBe(values.map((a) => `[${a}]`).join(""))
    })

    it("opens the new file when the updater gave the file a new name", async () => {
        setPlatform("linux", OLD)
        await getReady()
        updater.install = () => updater.emit("appimage-filename-updated", NEW)
        app.installAndRestart()
        expect(opened()).toBe(NEW)
        expect(names()).not.toContain("relaunch")
    })

    it("opens the old file again when it could not be replaced", async () => {
        setPlatform("linux", OLD)
        mocks.gone = [NEW]
        await getReady()
        app.installAndRestart()
        expect(opened()).toBe(OLD)
        expect(waiter()[2]).toBe(String(process.pid))
    })

    it("opens the downloaded file when the old one is removed and the new one did not arrive", async () => {
        setPlatform("linux", OLD)
        await getReady()
        updater.install = () => (mocks.gone = [OLD, NEW])
        app.installAndRestart()
        expect(opened()).toBe(FILE)
    })

    it("opens the app again when Windows could not start the install", async () => {
        setPlatform("win32")
        await getReady()
        updater.install = () => updater.emit("error", new Error("no file"))
        app.installAndRestart()
        expect(names()).toEqual(["quitAndInstall", "relaunch"])
    })

    it("opens other Linux packages again", async () => {
        setPlatform("linux")
        await getReady()
        app.installAndRestart()
        expect(mocks.calls).toEqual([["quitAndInstall", true, false], "relaunch"])
    })
})
