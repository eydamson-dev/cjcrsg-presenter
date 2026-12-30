// Which monitor holds the app, and which one the church looks at.
// No Electron calls in here, so it can be tested without monitors.

type Bounds = { x: number; y: number; width: number; height: number }
export type Monitor = { id: number; bounds: Bounds; internal?: boolean }

function center(bounds: Bounds) {
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
}

/** the middle of the place is on this monitor */
export function liesOn(place: Bounds, monitor: Bounds) {
    const { x, y } = center(place)
    return x >= monitor.x && x < monitor.x + monitor.width && y >= monitor.y && y < monitor.y + monitor.height
}

export function sameBounds(a: Bounds | undefined, b: Bounds | undefined) {
    return !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function overlapArea(a: Bounds, b: Bounds) {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    return Math.max(0, width) * Math.max(0, height)
}

function distance(a: Bounds, b: Bounds) {
    return Math.hypot(center(a).x - center(b).x, center(a).y - center(b).y)
}

/** the monitor with most of the app's window, or the nearest one when the window is outside of all */
export function getAppDisplay<T extends Monitor>(displays: T[], appBounds: Bounds | null): T | null {
    if (!appBounds) return displays[0] || null

    const sorted = [...displays].sort((a, b) => overlapArea(b.bounds, appBounds) - overlapArea(a.bounds, appBounds) || distance(a.bounds, appBounds) - distance(b.bounds, appBounds))
    return sorted[0] || null
}

/** the monitor for the output: never the one with the app, null when there is no other */
export function getChurchDisplay<T extends Monitor>(displays: T[], appBounds: Bounds | null, savedScreen?: string | null): T | null {
    const appDisplay = getAppDisplay(displays, appBounds)
    if (!appDisplay) return null

    // a mirrored monitor can be listed at the same place as the app's
    const others = displays.filter((a) => a !== appDisplay && !liesOn(a.bounds, appDisplay.bounds))
    return others.find((a) => String(a.id) === savedScreen) || others.find((a) => !a.internal) || others[0] || null
}
