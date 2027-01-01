import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { sendMain } from "../IPC/main"
import { activePopup, errorHasOccurred, special } from "../stores"

// "true" is a close that never asks, "restart" is "Restart now" in the update window
type CloseReason = boolean | "restart"

export function mustAskBeforeClose(reason: CloseReason) {
    // don't save automatically if an error has happened in case it breaks something
    if (get(errorHasOccurred)) return reason !== true
    return !reason && !!get(special).showClosePopup
}

let stopWaiting = () => {}
export function askBeforeClose(reason: CloseReason) {
    stopWaiting()
    activePopup.set("unsaved")
    if (reason !== "restart") return

    // there are many ways to cancel, and all of them close the window with the question
    const unsubscribe = activePopup.subscribe((popup) => {
        if (popup === "unsaved") return
        // "alert" is shown while the app closes
        if (popup !== "alert") sendMain(Main.UPDATE_FORGET_RESTART)
        stopWaiting()
    })
    stopWaiting = () => {
        unsubscribe()
        stopWaiting = () => {}
    }
}
