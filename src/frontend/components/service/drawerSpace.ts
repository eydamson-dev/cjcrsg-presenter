import { get } from "svelte/store"
import { activeDrawerTab, activePage, activeShow, drawer, focusMode } from "../../stores"
import { DEFAULT_DRAWER_HEIGHT } from "../../utils/common"
import { openService } from "./openService"

export const DRAWER_BAR_HEIGHT = 40

/** Leaves only the tabs of the drawer, so the open item gets the whole window. */
export function closeDrawer() {
    const { height } = get(drawer)
    if (height > DRAWER_BAR_HEIGHT) drawer.set({ height: DRAWER_BAR_HEIGHT, stored: height })
}

function openLibrary() {
    activeDrawerTab.set("shows")
    const { height, stored } = get(drawer)
    if (height <= DRAWER_BAR_HEIGHT) drawer.set({ height: Math.max(stored || 0, DEFAULT_DRAWER_HEIGHT), stored: null })
}

/**
 * Opening an item of the service closes the drawer, and opening an empty service opens the library to add items from.
 * It stays the way the user leaves it until something else is opened. Items opened from the library don't close it.
 */
export function startDrawerSpace() {
    let previousItem = ""
    let previousService = ""

    const stopItem = activeShow.subscribe((item) => {
        const id = item?.id || ""
        const isOpened = id !== previousItem
        previousItem = id
        if (isOpened && item?.index !== undefined && canChange()) closeDrawer()
    })
    const stopService = openService.subscribe((service) => {
        const id = service?.id || ""
        const isOpened = id !== previousService
        previousService = id
        if (isOpened && service && !service.isReadOnly && !service.itemCount && canChange()) openLibrary()
    })

    return () => {
        stopItem()
        stopService()
    }
}

const canChange = () => get(activePage) === "show" && !get(focusMode)
