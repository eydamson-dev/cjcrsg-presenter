import type { DrawerTabIds } from "../../../types/Tabs"
import { activeDrawerTab } from "../../stores"
import { drawerTabs } from "../../values/tabs"
import { KINDS, type ItemKind } from "./kinds"
import { switchKind } from "./openKind"

// The library is one tab in the code ("shows"), and two buttons on the screen: Songs and Presentations.

export type TabButton = { id: string; tab: DrawerTabIds; kind?: ItemKind; name: string; icon: string; title: string }

export const KIND_TABS = {
    song: { id: "songs", name: "tabs.songs", icon: "song", title: "tabs.songs_info" },
    presentation: { id: "presentations", name: "tabs.presentations", icon: "presentation", title: "tabs.presentations_info" }
}

/** The buttons of the drawer, in their order on the screen. */
export function getTabButtons(): TabButton[] {
    return Object.entries(drawerTabs).flatMap(([id, data]): TabButton[] => {
        const tab = id as DrawerTabIds
        // the Bible has a page of its own
        if (tab === "scripture") return []
        if (tab === "shows") return KINDS.map((kind) => ({ ...KIND_TABS[kind], tab, kind }))
        return [{ ...data, id, tab }]
    })
}

/** The id of the button that is open. */
export const getOpenButtonId = (activeTab: DrawerTabIds, openKind: ItemKind): string => (activeTab === "shows" ? KIND_TABS[openKind].id : activeTab)

export function openTabButton({ tab, kind }: Pick<TabButton, "tab" | "kind">) {
    if (kind) switchKind(kind)
    activeDrawerTab.set(tab)
}
