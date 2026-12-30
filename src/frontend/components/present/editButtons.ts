import { getContext, setContext } from "svelte"
import { clone } from "../helpers/array"
import { itemBoxes, type EditBoxSection, type EditInput } from "../edit/values/boxes"
import { sectionColors } from "../edit/values/item"
import type { ItemType } from "../../../types/Show"

// The edit tools of FreeShow as a row of buttons, where each button opens a small window with the fields of its section.
// "SlideItemTools" and "SongTools" turn it on, and "EditValues" draws it. Everywhere else the sections are in a list.

type Sections = { [key: string]: EditBoxSection }

export interface EditButton {
    id: string
    name: string
    icon?: string
    /** the words are enough, but in a small window there are only icons */
    iconWhenSmall?: boolean
    color?: string
    sections: string[]
}

const CONTEXT = "editButtons"
export const showAsButtons = () => setContext(CONTEXT, true)
/** the filters of a slide have no type, as they are always visible */
export const isShownAsButtons = (type: string) => (type === "text" || type === "item") && !!getContext(CONTEXT)

/** seldom used, in the "More…" window */
const MORE_SECTIONS = ["chords", "scrolling", "special", "shape_outside", "backdrop_filters", "CSS"]

const AUTO_SIZE = "increase_text"

const isKey = (key: string, value?: string) => (input: EditInput) => (input.key || input.id) === key && (value === undefined || input.value === value)

/** Leaves out everything that is in the text controls already. The inputs are not copied, as their values are changed later. */
export function getButtonSections(sections: Sections, type: string): Sections {
    const isTextbox = type === "text" && !!sections.default?.inputs.flat().some(isKey("font-family"))
    if (!isTextbox) return sections

    const { default: main, align, text, ...others } = sections
    const mainInputs = main.inputs.flat()
    const strikethrough = mainInputs.filter(isKey("text-decoration", "line-through"))
    // the other alignments are in the text controls, so this one is turned on and off
    const justify = (align?.inputs.flat() || []).filter(isKey("text-align", "justify"))
    justify.forEach((input) => (input.values.offValue = "center"))

    const autoSize = mainInputs.filter(isKey("textFit"))
    autoSize.forEach((input) => (input.values.style = ""))

    return {
        // the id is also the icon
        [AUTO_SIZE]: { name: "edit.auto_size", inputs: [autoSize] },
        text: {
            ...text,
            name: "present.spacing",
            inputs: [...(text?.inputs || []).filter((row) => !row.some(isKey("text-transform"))), [...strikethrough, ...justify]].filter((row) => row.length)
        },
        ...others
    }
}

export function getEditButtons(sections: Sections, type: string, itemType: ItemType = "text"): EditButton[] {
    const ids = Object.keys(sections)
    const buttons: EditButton[] = ids
        .filter((id) => !MORE_SECTIONS.includes(id))
        .map((id) => {
            if (id === "default") return type === "item" ? { id, name: "present.box", icon: "item", sections: [id] } : { id, name: `items.${itemType}`, icon: itemBoxes[itemType]?.icon, sections: [id] }
            return { id, name: sections[id].name || `edit.${id}`, icon: id, iconWhenSmall: id === AUTO_SIZE, color: sectionColors[id as keyof typeof sectionColors], sections: [id] }
        })

    const more = ids.filter((id) => MORE_SECTIONS.includes(id))
    if (more.length) buttons.push({ id: "more", name: "present.more", icon: "more", iconWhenSmall: true, sections: more })

    return buttons
}

/** What a style with many parts looks like before any of them is changed, so one part can be changed without the others being empty. */
export function getDefaultStyle(section: EditBoxSection | undefined, key: string) {
    const parts = (section?.inputs.flat() || []).filter((input) => input.key === key && input.valueIndex !== undefined)
    return clone(parts)
        .sort((a, b) => a.valueIndex! - b.valueIndex!)
        .map(({ value, extension }) => `${value}${extension || ""}`)
        .join(" ")
}

/** Text has a shadow from the start, so there the button takes it off. */
export const isRemoveValue = (section: EditBoxSection) => Object.values(section.expandAutoValue || {}).some((value) => String(value).includes("/ 0)"))

/** Sections with a checkbox or a list of choices don't need a button to turn them on. */
export const canAdd = (section: EditBoxSection) => !!section.expandAutoValue && !Object.keys(section.expandAutoValue).some((id) => section.inputs.flat().some((input) => input.id === id && input.id !== "style"))
