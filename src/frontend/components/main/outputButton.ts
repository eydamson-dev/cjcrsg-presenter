// The output button at the top right, its menu and the window "Choose monitor"
import type { Display } from "electron"
import { get } from "svelte/store"
import { liesOn } from "../../../electron/output/helpers/churchDisplay"
import { OUTPUT } from "../../../types/Channels"
import { Main } from "../../../types/IPC/Main"
import type { Output, Outputs } from "../../../types/Output"
import { requestMain } from "../../IPC/main"
import { activePage, activePopup, outputDisplay, outputs, popupData, settingsTab } from "../../stores"
import { send } from "../../utils/request"
import { keysToID, sortByName } from "../helpers/array"
import { getActiveOutputs, toggleOutputs } from "../helpers/output"

/** a monitor as GET_DISPLAYS tells it */
export type Monitor = Display & { hasApp?: boolean }

const DOUBLE_CLICK = 800
let lastPress = 0
let looking = false

/** one press turns the output on, the next one off, and nothing asks (the button and Ctrl+O) */
export async function pressOutputButton(force = false) {
    const now = Date.now()
    // the state follows only when the output windows answer, so a double click must count once
    if (looking || now - lastPress < DOUBLE_CLICK) return
    lastPress = now

    if (get(outputDisplay)) {
        if (!force) toggleOutputs(null, { state: false })
        return
    }
    if (force) return toggleOutputs(null, { force: true })

    if (needsMonitor()) {
        looking = true
        const monitors = await requestMain(Main.GET_DISPLAYS)
        looking = false

        // turned on in another way while the answer was on its way
        if (get(outputDisplay)) return
        if (monitors?.length === 1) return openChooseMonitor()
    }

    toggleOutputs(null, { state: true })
}

// an output that is not shown, or has a locked place, needs no second monitor
function needsMonitor() {
    return getActiveOutputs(get(outputs), false).some((id) => {
        const output = get(outputs)[id]
        return !!output?.enabled && !output.invisible && !output.boundsLocked
    })
}

export function openChooseMonitor() {
    popupData.set({ activateOutput: true })
    activePopup.set("choose_screen")
}

export function openOutputSettings() {
    settingsTab.set("display_settings")
    activePage.set("settings")
}

/** the order that gives the monitors their numbers, the same as in the settings */
export function sortMonitors(monitors: Monitor[]) {
    return [...monitors].sort((a, b) => a.bounds.x - b.bounds.x).sort((a, b) => Number(b.internal) - Number(a.internal))
}

/** monitors that are beside each other make a row from left to right, a row that is higher comes first */
export function getMonitorRows(monitors: Monitor[]) {
    const isLevelWith = (a: Monitor, b: Monitor) => a.bounds.y + a.bounds.height / 2 >= b.bounds.y && a.bounds.y + a.bounds.height / 2 < b.bounds.y + b.bounds.height

    const rows: Monitor[][] = []
    const fromTop = [...monitors].sort((a, b) => a.bounds.y - b.bounds.y)
    fromTop.forEach((monitor) => {
        const row = rows.find(([first]) => isLevelWith(monitor, first) || isLevelWith(first, monitor))
        if (row) row.push(monitor)
        else rows.push([monitor])
    })

    return rows.map((row) => row.sort((a, b) => a.bounds.x - b.bounds.x))
}

export async function showMonitorNumbers() {
    const monitors = await requestMain(Main.GET_DISPLAYS)
    if (monitors) send(OUTPUT, ["IDENTIFY_SCREENS"], sortMonitors(monitors))
}

/** the output "Choose monitor" is for: the first one that is on a monitor the church can see */
export function getMonitorOutputId(list: Outputs, monitors: Monitor[]) {
    const windows = sortByName(keysToID(list)).filter((a) => a.enabled && !a.invisible)
    // the church's screen before the one of the stage
    const sorted = [...windows.filter((a) => !a.stageOutput), ...windows.filter((a) => a.stageOutput)]

    const placed = sorted.find((output) => monitors.some((a) => !a.hasApp && liesOn(output.bounds, a.bounds)))
    return (placed || sorted[0])?.id || ""
}

/** the monitor the output is set to, also when the output is off */
export function getOutputMonitor(output: Output | undefined, monitors: Monitor[]) {
    if (!output) return null
    return monitors.find((a) => liesOn(output.bounds, a.bounds)) || monitors.find((a) => a.id.toString() === output.screen) || null
}

/** only sets the place of the output, it does not turn it on or off */
export function moveToMonitor(outputId: string, monitor: Monitor) {
    const output = get(outputs)[outputId]
    if (!output || monitor.hasApp || output.boundsLocked || output.forcedResolution?.width) return

    const { x, y, width, height } = monitor.bounds
    const place = { bounds: { x, y, width, height }, screen: monitor.id.toString() }
    outputs.update((a) => {
        Object.assign(a[outputId], place)
        return a
    })
    send(OUTPUT, ["UPDATE_BOUNDS"], { id: outputId, ...place })
}
