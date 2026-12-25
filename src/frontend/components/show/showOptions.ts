import { get } from "svelte/store"
import { uid } from "uid"
import { activePopup, selected, shows, showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { duplicate } from "../helpers/clipboard"
import { removeTemplatesFromShow } from "../helpers/show"

export function toggleShowLock(showId: string) {
    const shouldBeLocked = !get(showsCache)[showId]?.locked

    showsCache.update((a) => {
        if (!a[showId]) return a
        a[showId].locked = shouldBeLocked

        removeTemplatesFromShow(showId)
        return a
    })
    shows.update((a) => {
        if (shouldBeLocked) a[showId].locked = true
        else delete a[showId].locked
        return a
    })
}

/** Opens another arrangement of the show. "item" is its place in the open project, that also remembers it. */
export function setActiveLayout(showId: string, layoutId: string, item: { store: any; projectId: string; index: number } | null) {
    const layouts = get(showsCache)[showId]?.layouts
    if (!layouts) return

    const layoutInfo: any = clone(layouts[layoutId])
    if (layoutInfo?.id) delete layoutInfo.id

    showsCache.update((a) => {
        if (!a[showId].settings) a[showId].settings = { activeLayout: "", template: null }
        a[showId].settings.activeLayout = layoutId
        return a
    })

    // set active layout in project
    if (Object.keys(layouts).length < 2 || !item) return
    item.store.update((a) => {
        const projectItem = a[item.projectId]?.shows?.[item.index]
        if (projectItem) {
            projectItem.layout = layoutId
            projectItem.layoutInfo = layoutInfo
        }
        return a
    })
}

/** Creates a copy of the arrangement, and asks for its name if there is none. */
export function addLayout(name = "") {
    const layoutId = uid()

    if (!name) {
        setTimeout(() => {
            selected.set({ id: "layout", data: [{ id: layoutId }] })
            activePopup.set("rename")
        })
    }

    duplicate({ id: "layout", data: [{ name, newId: layoutId }] })
}
