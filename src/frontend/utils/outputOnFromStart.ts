/**
 * The output is on when the app opens. This is switched on once for who already has the app,
 * who turns it off after that keeps it off.
 */
export function turnOnOutputFromStart(settings: { autoOutput?: boolean; special?: any }) {
    if (settings.special?.outputOnFromStart) return

    settings.autoOutput = true
    settings.special = { ...settings.special, outputOnFromStart: true }
}
