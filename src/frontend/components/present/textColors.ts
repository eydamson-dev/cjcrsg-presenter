// Colors for text on a slide, and which of them are easy to read on its background

export const TEXT_COLORS = [
    ["#FFFFFF", "#FFC9C9", "#FFE3C2", "#FFF0B3", "#CFF5D3", "#C2F2F7", "#CDE6FF", "#E1D6FF", "#FFD9E6"],
    ["#ADB5BD", "#FF6B6B", "#FFA84A", "#FFD43B", "#69DB7C", "#3BC9DB", "#4DABF7", "#9775FA", "#F783AC"],
    ["#000000", "#C92A2A", "#D9480F", "#A67600", "#237A33", "#0C7285", "#1862AB", "#5F3DC4", "#A61E4D"]
]

const LIGHT_TEXT = ["#FFFFFF", "#FFF3D6", "#FFD54A", "#9ED5FF", "#FFD0B8", "#B9F3D0"]
const DARK_TEXT = ["#10131F", "#14264B", "#6B1226", "#123B2E", "#3C2A63", "#5A3410"]

const READABLE_CONTRAST = 4.5

type Rgb = [number, number, number]

function toRgb(hex: string): Rgb {
    const value = hex.replace("#", "")
    const full = value.length === 3 ? [...value].map((a) => a + a).join("") : value
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0) as Rgb
}

/** Reads "#fff", "#FFFFFF", "rgb(255 255 255)" and "rgb(255, 255, 255)". Returns "" for anything else, like gradients. */
export function toHexColor(color: string | undefined) {
    const value = (color || "").trim()
    if (/^#([\da-f]{3}|[\da-f]{6})$/i.test(value)) return "#" + toRgb(value).map(toHexPart).join("")
    const rgb = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i)
    if (rgb)
        return (
            "#" +
            rgb
                .slice(1, 4)
                .map((a) => toHexPart(Number(a)))
                .join("")
        )
    if (value === "white") return "#FFFFFF"
    if (value === "black") return "#000000"
    return ""
}
const toHexPart = (value: number) => Math.min(255, value).toString(16).padStart(2, "0").toUpperCase()

function getLuminance(hex: string) {
    const [r, g, b] = toRgb(hex).map((value) => {
        const part = value / 255
        return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast: from 1 (the same color) to 21 (black on white). */
export function getTextContrast(a: string, b: string) {
    const [dark, light] = [getLuminance(a), getLuminance(b)].sort((x, y) => x - y)
    return (light + 0.05) / (dark + 0.05)
}

/** The colors that are easiest to read on this background. */
export function suggestTextColors(background: string, count = 5) {
    const isDark = getTextContrast("#FFFFFF", background) >= getTextContrast("#000000", background)
    const colors = isDark ? [...LIGHT_TEXT, ...DARK_TEXT] : [...DARK_TEXT, ...LIGHT_TEXT]

    const readable = colors.filter((color) => getTextContrast(color, background) >= READABLE_CONTRAST)
    if (readable.length >= count) return readable.slice(0, count)

    return [...colors].sort((a, b) => getTextContrast(b, background) - getTextContrast(a, background)).slice(0, count)
}

export type ColorName = "white" | "black" | "gray" | "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "navy" | "purple" | "pink" | "brown"

/** A simple name for any color. */
export function getColorName(hex: string): ColorName {
    const [r, g, b] = toRgb(hex).map((value) => value / 255)
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const range = max - min
    const lightness = (max + min) / 2

    if (max < 0.13) return "black"
    if (min > 0.94) return "white"
    if (range < 0.09) return lightness > 0.9 ? "white" : "gray"

    let hue = 0
    if (max === r) hue = ((g - b) / range) % 6
    else if (max === g) hue = (b - r) / range + 2
    else hue = (r - g) / range + 4
    hue = (hue * 60 + 360) % 360

    if (hue >= 200 && hue < 255) return lightness < 0.27 ? "navy" : "blue"
    if (hue < 15 || hue >= 345) return lightness > 0.72 ? "pink" : "red"
    if (hue < 42) return lightness < 0.35 ? "brown" : "orange"
    if (hue < 70) return "yellow"
    if (hue < 165) return "green"
    if (hue < 200) return "teal"
    if (hue < 290) return "purple"
    return "pink"
}

export function isLightColor(hex: string) {
    return getTextContrast(hex, "#000000") > getTextContrast(hex, "#FFFFFF")
}

/** Puts the last used value first, without repeating it. */
export function addRecent(recent: string[] | undefined, value: string, max = 6) {
    return [value, ...(recent || []).filter((a) => a !== value)].slice(0, max)
}
