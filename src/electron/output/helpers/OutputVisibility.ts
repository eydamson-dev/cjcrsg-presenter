import type { BrowserWindow, Display, Rectangle } from "electron"
import { screen } from "electron"
import { mainWindow, toApp } from "../.."
import { MAIN, OUTPUT } from "../../../types/Channels"
import type { Output } from "../../../types/Output"
import { OutputHelper } from "../OutputHelper"
import { getAppDisplay, getChurchDisplay, liesOn, sameBounds } from "./churchDisplay"
import { setOutputAlwaysOnTop } from "./OutputAlwaysOnTop"
import { OutputBounds } from "./OutputBounds"

type OutputPlace = { id?: string; bounds: Rectangle; boundsLocked?: boolean; invisible?: boolean; screen?: string | null; forcedResolution?: any }

// the place of a new output, before a monitor was found or chosen
const FIRST_BOUNDS = { x: 0, y: 0, width: 1920, height: 1080 }

export class OutputVisibility {
    /** set by whoever depends on which outputs are on a monitor */
    static shownChanged: (() => void) | null = null

    static async toggleOutputs(data: { outputs: (Output & { id: string })[]; state: boolean; force?: boolean; autoStartup?: boolean; autoPosition?: boolean }) {
        const newStates: { id: string; active: boolean | "invisible" }[] = []

        // list order decides stacking; offscreen outputs are created first (awaited) so displayed ones can join their render
        const rendersOffscreen = (o: Output) => !!(o.ndi || o.omt || o.webrtc || o.rtmp || o.blackmagic || o.invisible)
        const needsWindow = (o: Output & { id: string }) => {
            const win = OutputHelper.getOutput(o.id)?.window
            return !win || win.isDestroyed()
        }
        for (const output of data.outputs.filter(needsWindow).filter(rendersOffscreen)) {
            await OutputHelper.Lifecycle.createOutput(output)
        }

        data.outputs.forEach((output) => {
            const autoPosition = output.boundsLocked ? false : data.autoPosition
            const newState = OutputVisibility.toggleOutput(output, data.state, data.autoStartup, autoPosition, data.force)
            newStates.push({ id: output.id, active: newState })
        })

        toApp(OUTPUT, { channel: "OUTPUT_STATE", data: newStates })
        this.shownChanged?.()
    }

    static toggleOutput(output: Output & { id: string }, state: boolean, autoStartup?: boolean, autoPosition?: boolean, force?: boolean) {
        if (!output?.id) return false

        let window: BrowserWindow = OutputHelper.getOutput(output.id)?.window

        if (!window || window.isDestroyed()) {
            OutputHelper.Lifecycle.createOutput(output)
            window = OutputHelper.getOutput(output.id)?.window
            if (!window || window.isDestroyed()) return false
        }

        if (output.invisible) {
            OutputHelper.setOutput(output.id, { ...OutputHelper.getOutput(output.id), invisible: true })
            if (window.isVisible()) this.hideWindow(window)
            // capture-only: render at the configured resolution (DPI-corrected)
            OutputBounds.updateBounds({ id: output.id, bounds: output.bounds })
            return "invisible"
        }

        const displays = screen.getAllDisplays()
        const isSingleScreenAutoStartup = autoStartup && displays.length <= 1
        if (isSingleScreenAutoStartup) return false

        const bounds: Rectangle = this.resolveOutputBounds(output, autoPosition)

        const isAutomatic = autoPosition || autoStartup
        const checkIfCovering = !force && !output.boundsLocked
        const windowCoveringMain = checkIfCovering && (isAutomatic ? this.isCoveringApp(bounds) : this.amountCovered(bounds, this.getMainWindowBounds()) > 0.5)
        // its monitor is not connected: the system would move the window over the app
        const isOutside = checkIfCovering && isAutomatic && !displays.some((a) => liesOn(bounds, a.bounds))
        const invalidWindowPosition = isOutside || (windowCoveringMain && (isAutomatic || this.isAlwaysOnTop(window)))

        OutputHelper.getOutput(output.id).screen = output.screen

        if (state === true && !invalidWindowPosition) {
            // in place before it is visible, so it is never seen over the app
            if (!window.isVisible()) {
                OutputBounds.disableWindowMoveListener()
                window.setBounds(bounds)
            }
            this.showWindow(window, output.alwaysOnTop !== false)

            const display = autoPosition ? displays.find((a) => sameBounds(a.bounds, bounds)) : null
            const isNewPlace = display && (display.id.toString() !== output.screen || !sameBounds(output.bounds, bounds))
            if (isNewPlace) this.moveToDisplay(output.id, display)
            else OutputHelper.Bounds.updateBounds({ id: output.id, bounds })
            return true
        } else {
            this.hideWindow(window, output)
            // returning to capture-only: render at the configured resolution (DPI-corrected)
            OutputBounds.updateBounds({ id: output.id, bounds: output.bounds })

            if (state === true && !autoStartup) toApp(MAIN, { channel: "ALERT", data: "error.display" })
            return false
        }
    }

    /** the monitor with the app's window */
    static getAppDisplay(): Display | null {
        return getAppDisplay(screen.getAllDisplays(), this.getMainWindowBounds())
    }

    /** the monitor an output should be moved to, null when it can stay where it is or there is no other monitor */
    static findDisplay(output: OutputPlace): Display | null {
        if (output.boundsLocked || output.invisible || output.forcedResolution?.width) return null
        // more than one output: each keeps the place it was given
        if (OutputHelper.getKeys().some((id) => id !== output.id)) return null

        const displays = screen.getAllDisplays()
        const appDisplay = this.getAppDisplay()
        const isPlaced = !!(output.bounds?.width && output.bounds?.height) && (!!output.screen || !sameBounds(output.bounds, FIRST_BOUNDS))
        const isOnOther = isPlaced && !!appDisplay && !liesOn(output.bounds, appDisplay.bounds) && displays.some((a) => liesOn(output.bounds, a.bounds))
        if (isOnOther) return null

        return getChurchDisplay(displays, this.getMainWindowBounds(), output.screen)
    }

    /** moves the output, and tells the app so the monitor is shown as chosen and is kept */
    static moveToDisplay(id: string, display: Display) {
        const output = OutputHelper.getOutput(id)
        if (!output) return

        const bounds = { ...display.bounds }
        const screenId = display.id.toString()
        output.screen = screenId
        OutputHelper.Lifecycle.boundsChanged({ id, bounds, screen: screenId })
        toApp(OUTPUT, { channel: "MOVE", data: { id, bounds, screen: screenId } })
    }

    static resolveOutputBounds(output: Partial<Output> & OutputPlace, autoPosition = false): Rectangle {
        const displays = screen.getAllDisplays()
        const primaryBounds = displays.length ? displays[0].bounds : { x: 0, y: 0, width: 1920, height: 1080 }
        const hasValidBounds = !!(output.bounds?.width && output.bounds?.height)
        const outputBounds = hasValidBounds ? output.bounds : primaryBounds

        // never auto position locked bounds
        if (output.boundsLocked) return outputBounds

        // a place on the app's monitor is not kept when there is another monitor
        const foundDisplay = autoPosition ? this.findDisplay(output) : null
        if (foundDisplay) return { ...foundDisplay.bounds }

        // 1. Primary: Preserve valid coordinates if already within an active physical display
        if (displays.length > 0 && hasValidBounds && output.bounds) {
            if (displays.some((d) => liesOn(output.bounds, d.bounds))) return output.bounds
        }

        // 2. Secondary fallback: Look up by target display ID if coordinates are off-screen (e.g. topology changed)
        if (displays.length > 0 && output.screen) {
            const isCoveringMain = this.amountCovered(outputBounds, this.getMainWindowBounds()) > 0.5
            const targetDisplay = isCoveringMain ? null : displays.find((d) => d.id.toString() === output.screen)
            if (targetDisplay) return { ...targetDisplay.bounds }
        }

        // fallback to the monitor without the app if not locked and autoPosition requested or bounds are undefined
        if (autoPosition || !hasValidBounds) {
            const churchDisplay = getChurchDisplay(displays, this.getMainWindowBounds(), output.screen)
            if (churchDisplay) return { ...churchDisplay.bounds }
        }

        return outputBounds
    }

    /** an output that is on the screen, on a monitor */
    static isShown(id: string) {
        const output = OutputHelper.getOutput(id)
        return !!output?.window && !output.window.isDestroyed() && !output.invisible && output.window.isVisible()
    }

    /** the output hides most of the app's window, or most of the output is on it */
    static isCoveringApp(bounds: Rectangle) {
        const appBounds = this.getMainWindowBounds()
        if (!appBounds) return false
        return this.amountCovered(bounds, appBounds) > 0.5 || this.amountCovered(appBounds, bounds) > 0.5
    }

    /** a monitor was unplugged: turn off what was on it, before the system moves it over the app */
    static hideOutputsOnDisplay(display: { bounds: Rectangle }) {
        this.hideOutputs((id) => {
            const bounds = OutputHelper.getOutput(id).intendedBounds
            return !!bounds && liesOn(bounds, display.bounds)
        })
    }

    /** the app's own monitor was unplugged, and the system moved the app under the output */
    static hideOutputsOverApp() {
        this.hideOutputs((id) => {
            const output = OutputHelper.getOutput(id)
            return !output.boundsLocked && this.isCoveringApp(output.window.getBounds())
        })
    }

    private static hideOutputs(shouldHide: (id: string) => boolean) {
        const ids = OutputHelper.getKeys().filter((id) => this.isShown(id) && shouldHide(id))
        if (!ids.length) return

        ids.forEach((id) => this.hideWindow(OutputHelper.getOutput(id).window))
        toApp(OUTPUT, { channel: "OUTPUT_STATE", data: ids.map((id) => ({ id, active: false })) })
        this.shownChanged?.()
    }

    static amountCovered(displayBounds: Rectangle, windowBounds: Rectangle | null) {
        if (!windowBounds) return 0

        const overlapX = Math.max(0, Math.min(displayBounds.x + displayBounds.width, windowBounds.x + windowBounds.width) - Math.max(displayBounds.x, windowBounds.x))
        const overlapY = Math.max(0, Math.min(displayBounds.y + displayBounds.height, windowBounds.y + windowBounds.height) - Math.max(displayBounds.y, windowBounds.y))
        const overlapArea = overlapX * overlapY

        const totalArea = displayBounds.width * displayBounds.height
        const overlapAmount = overlapArea / totalArea

        return overlapAmount
    }

    private static getMainWindowBounds(): Rectangle | null {
        try {
            if (!mainWindow || mainWindow.isDestroyed()) return null
            return mainWindow.getBounds()
        } catch {
            return null
        }
    }

    private static isAlwaysOnTop(window: BrowserWindow): boolean {
        try {
            return !window.isDestroyed() && window.isAlwaysOnTop() === true
        } catch {
            return false
        }
    }

    // MacOS Menu Bar
    // https://stackoverflow.com/questions/39091964/remove-menubar-from-electron-app
    // https://stackoverflow.com/questions/69629262/how-can-i-hide-the-menubar-from-an-electron-app
    // https://github.com/electron/electron/issues/1415
    // https://github.com/electron/electron/issues/1054

    static showWindow(window: BrowserWindow, alwaysOnTop = true) {
        if (!window || window.isDestroyed()) return

        window.showInactive()
        if (alwaysOnTop) setOutputAlwaysOnTop(window, true)
        window.moveTop()
    }

    static hideWindow(window: BrowserWindow, data: Output | null = null) {
        if (!window || window.isDestroyed()) return

        OutputBounds.disableWindowMoveListener()

        window.setKiosk(false)
        window.hide()

        // seems to be fixed:
        if (!data) return

        // // this is only needed if the output is being captured!! (has to reset for capture to work when window is hidden)
        // const captureEnabled = Object.values(OutputHelper.getOutput(data.id!)?.captureOptions?.options || {}).find((a) => a === true)
        // if (!captureEnabled) return

        // console.info("RESTARTING OUTPUT:", data.id)
        // toApp(OUTPUT, { channel: "RESTART", data: { id: data.id } })
    }

    /*
    static hideAllPreviews() {
        OutputHelper.getKeys().forEach((outputId) => {
            let output = OutputHelper.getOutput(outputId)
            if (output.previewWindow) output.previewWindow.hide()
        })
    }

    static showAllPreviews() {
        OutputHelper.getKeys().forEach((outputId) => {
            let output = OutputHelper.getOutput(outputId)
            if (output.previewWindow) output.previewWindow.showInactive()
        })
    }
    */
}
