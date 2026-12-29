// In the Media tab a click only selects, and the play button shows the item on the screen.
// The same cards are used in pickers, where a click still chooses.

import type { SelectIds } from "../../../types/Main"
import { selected } from "../../stores"

export const MEDIA_TAB = "mediaTab"

export function selectClicked(e: MouseEvent, id: SelectIds, data: any) {
    // those are handled by SelectElem, to select more than one
    if (e.ctrlKey || e.metaKey || e.shiftKey) return
    selected.set({ id, data: [data] })
}
