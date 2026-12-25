import { get, writable } from "svelte/store"
import { activeEdit } from "../../stores"
import { getSavedRange, getSelectionRange, isSelectionBackward, restoreSelection } from "../edit/scripts/textStyle"
import { clone } from "../helpers/array"
import type { TextSelection } from "./textStyles"

const highlights: Map<string, unknown> | undefined = typeof CSS === "undefined" ? undefined : (CSS as any).highlights

/** Remembers the words that are selected in a slide or an overlay, also while a control is used. */
export function trackTextSelection(editArea: string) {
    const selection = writable<TextSelection>(null)
    const getTextElem = () => document.querySelector(editArea)?.querySelectorAll(".editItem")?.[get(activeEdit).items[0]]?.querySelector(".edit")

    function set(newSelection: TextSelection) {
        selection.set(newSelection)
        highlights?.delete("selection")
    }

    function selectionChanged() {
        const node = window.getSelection()?.anchorNode
        const elem = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement
        if (document.activeElement?.closest(".edit") && elem?.closest(`${editArea} .edit`)) {
            set(getSelectionRange())
            return
        }

        // keep it while typing in one of the controls, and show what is selected
        const current = get(selection)
        if (!current || !document.activeElement?.closest(".editTools")) return
        const textElem = getTextElem()
        const range = textElem ? getSavedRange(textElem, current)?.range : null
        if (range) highlights?.set("selection", new (window as any).Highlight(range))
    }

    const unsubscribe = activeEdit.subscribe(({ items }) => {
        if (!items.length) set(null)
    })
    document.addEventListener("selectionchange", selectionChanged)

    return {
        subscribe: selection.subscribe,
        /** changes the text, and selects the same words again when it's drawn */
        keep(change: () => void) {
            const saved = clone(get(selection))
            const isBackward = isSelectionBackward(window.getSelection())
            change()

            if (!saved?.length) return
            requestAnimationFrame(() => {
                const textElem = getTextElem()
                if (!textElem) return
                selection.set(saved)
                restoreSelection(textElem, saved, isBackward)
            })
        },
        stop() {
            unsubscribe()
            document.removeEventListener("selectionchange", selectionChanged)
            highlights?.delete("selection")
        }
    }
}
