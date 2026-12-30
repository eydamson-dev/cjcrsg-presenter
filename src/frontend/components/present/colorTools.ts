import { slideFilterSections } from "../edit/values/filters"

// The color tools of a picture or video: each reads and writes its own part of a CSS "filter" text.
// Values are the ones that are shown: percent, pixels for the blur, and degrees.

export type ColorKey = "brightness" | "contrast" | "saturate" | "blur" | "hue-rotate" | "invert"

/** In the order of the buttons */
export const COLOR_KEYS: ColorKey[] = ["brightness", "contrast", "saturate", "blur", "hue-rotate", "invert"]

const SHOWN: { [key in ColorKey]: { name: string; unit: string; factor: number } } = {
    brightness: { name: "filter.brightness", unit: "%", factor: 100 },
    contrast: { name: "filter.contrast", unit: "%", factor: 100 },
    saturate: { name: "present.color_strength", unit: "%", factor: 100 },
    blur: { name: "filter.blur", unit: "", factor: 1 },
    "hue-rotate": { name: "present.change_colors", unit: "°", factor: 1 },
    invert: { name: "filter.invert", unit: "%", factor: 100 }
}

const round = (value: number) => Number(value.toFixed(4))

export function getColorTool(key: ColorKey) {
    const input = slideFilterSections.filters.inputs.flat().find((a) => a.key === key)!
    const values: any = input.values
    const { name, unit, factor } = SHOWN[key]
    const toShown = (value: number) => round((value / ((input as any).multiplier || 1)) * factor)

    return {
        key,
        name,
        unit,
        factor,
        extension: ((input as any).extension || "") as string,
        normal: round(Number(input.value) * factor),
        // of the slider
        min: toShown(values.sliderValues?.min ?? values.min ?? 0),
        max: toShown(values.sliderValues?.max ?? values.max),
        /** the highest that can be stored */
        highest: toShown(values.max)
    }
}

// a function with what is in it, such as "drop-shadow(0 0 rgb(0, 0, 0))"
const FUNCTION = /[a-z][a-z0-9-]*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi
const getName = (part: string) => part.slice(0, part.indexOf("("))

export function readColor(filter: string, key: ColorKey): number {
    const { normal, factor } = getColorTool(key)

    const own = (filter.match(FUNCTION) || []).filter((part) => getName(part) === key).pop()
    if (!own) return normal

    const text = own.slice(own.indexOf("(") + 1, -1).trim()
    const value = parseFloat(text)
    if (isNaN(value)) return normal

    return round((text.endsWith("%") ? value / 100 : value) * factor)
}

/** The new text. A normal value is left out, and what belongs to no tool or to another one stays. */
export function setColor(filter: string, key: ColorKey, value: number): string {
    const { normal, factor, extension, highest } = getColorTool(key)

    const stored = Math.min(highest, Math.max(0, value))
    const written = stored === normal ? "" : `${key}(${round(stored / factor)}${extension})`

    let isPlaced = false
    let text = (filter === "none" ? "" : filter).replace(FUNCTION, (part) => {
        if (getName(part) !== key) return part
        const replacement = isPlaced ? "" : written
        isPlaced = true
        return replacement
    })
    if (!isPlaced) text = `${text} ${written}`

    return text.replace(/\s+/g, " ").trim()
}

export const resetColor = (filter: string, key: ColorKey) => setColor(filter, key, getColorTool(key).normal)
