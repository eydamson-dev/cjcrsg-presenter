import { get } from "svelte/store"
import { activeDrawerTab, activePage, drawer, drawerTabsData, focusMode } from "../../stores"
import { DEFAULT_DRAWER_HEIGHT } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { openService } from "./openService"

export const DRAWER_BAR_HEIGHT = 40

const canChange = () => get(activePage) === "show" && !get(focusMode)

/**
 * Leaves only the tabs of the drawer, so the open item gets the whole window.
 * For something that is opened in the service or just made. Opening something from the library doesn't close it.
 */
export function makeRoomForItem() {
    if (!canChange()) return

    // it should also not open again, if it closed because of an editor
    const { height, stored } = get(drawer)
    drawer.set({ height: DRAWER_BAR_HEIGHT, stored: height > DRAWER_BAR_HEIGHT ? height : stored })
}

/** The height the drawer had before it was closed. */
export const getOpenHeight = (stored: number | null) => (stored && stored > DRAWER_BAR_HEIGHT ? stored : DEFAULT_DRAWER_HEIGHT)

function openLibrary() {
    if (getAccess("shows").global === "none" || get(drawerTabsData).shows?.enabled === false) return

    activeDrawerTab.set("shows")
    const { height, stored } = get(drawer)
    if (height <= DRAWER_BAR_HEIGHT) drawer.set({ height: getOpenHeight(stored), stored: null })
}

/** Opening an empty service opens the library, to add items from. */
export function startDrawerSpace() {
    let previousService = ""

    return openService.subscribe((service) => {
        const id = service?.id || ""
        const isOpened = id !== previousService
        previousService = id
        if (isOpened && service && !service.isReadOnly && !service.itemCount && canChange()) openLibrary()
    })
}
