import type { MediaStyle } from "../../../types/Main"
import type { Resolution } from "../../../types/Settings"
import { getStyles } from "../helpers/style"
import { toHeight } from "./backgroundStyle"
import { changeCommon, readCommon, setStyles } from "./commonTools"

// The box around a picture or video that is shown by itself. It's the whole screen, until its size is changed.
// "MediaStyle.box" has the CSS text of the Common tools. Flip and Opacity stay in the keys that older files have.

const SCREEN = { left: 0, top: 0, width: 1920, height: 1080 }
type Side = keyof typeof SCREEN
const SIDES = Object.keys(SCREEN) as Side[]
/** What Size counts from, and Reset goes back to */
export const FULL_BOX = SIDES.map((key) => `${key}:${SCREEN[key]}px;`).join("")

const OPACITY = /(^|\s)opacity\(\s*([\d.]+)(%?)\s*\)/g

function readOpacity(filter: string) {
    const [, , value, unit] = [...filter.matchAll(OPACITY)].pop() || []
    return value === undefined ? 1 : Number(value) / (unit ? 100 : 1)
}

function writeOpacity(filter: string, opacity: number) {
    if (readOpacity(filter) === opacity) return filter
    // first, because the chosen look is found at the end
    return [opacity < 1 ? `opacity(${opacity})` : "", filter.replace(OPACITY, "").trim()].filter(Boolean).join(" ")
}

/** All of it as one CSS text, for the Common tools. */
export function joinFileBox(file: MediaStyle): string {
    const styles = getStyles(file.box)
    let style = setStyles(file.box || "", Object.fromEntries(SIDES.filter((key) => !styles[key]).map((key) => [key, `${SCREEN[key]}px`])))

    if (file.flipped) style = changeCommon(style, { key: "flip", axis: "X" })
    if (file.flippedY) style = changeCommon(style, { key: "flip", axis: "Y" })

    const opacity = readOpacity(file.filter || "")
    return opacity < 1 ? setStyles(style, { opacity: String(opacity) }) : style
}

/** The settings of the file, from the text of the Common tools. What is undefined is not set. */
export function splitFileBox(style: string, filter = ""): Pick<MediaStyle, "box" | "flipped" | "flippedY" | "filter"> {
    const { flipX, flipY, opacity, left, top, width, height } = readCommon(style)

    let box = style
    if (flipX) box = changeCommon(box, { key: "flip", axis: "X" })
    if (flipY) box = changeCommon(box, { key: "flip", axis: "Y" })
    // a style that was copied from a text can have an inner space
    box = setStyles(box, { opacity: null, padding: null })

    const place = { left, top, width, height }
    if (SIDES.every((key) => place[key] === SCREEN[key])) box = setStyles(box, Object.fromEntries(SIDES.map((key) => [key, null])))

    return { box: box || undefined, flipped: flipX || undefined, flippedY: flipY || undefined, filter: writeOpacity(filter, opacity / 100) || undefined }
}

// DRAW

export interface BoxCSS {
    screen: string
    box: string
    frame: string
}

/** The others fill the whole box. */
export const isContained = (fit: string | undefined) => !["cover", "fill", "blur"].includes(fit || "")

/** The size of what is left of a picture, or null when nothing is known about it. */
export function getCroppedSize(size: Resolution | null | undefined, cropping: MediaStyle["cropping"]): Resolution | null {
    if (!size) return null
    const width = size.width - (cropping?.left || 0) - (cropping?.right || 0)
    const height = size.height - (cropping?.top || 0) - (cropping?.bottom || 0)
    return width > 0 && height > 0 ? { width, height } : null
}

const BOX_KEYS = ["transform", "background", "background-color", "backdrop-filter"]
const NOT_DRAWN = [...SIDES, "padding", "opacity"]

/**
 * For the three elements around a picture or video: the screen, the box on it with its color, and the frame around the picture as it is seen.
 * All sizes follow the element of the screen, so a small preview looks the same. Null without a box.
 */
export function getBoxCSS(style: string | undefined, fit: string | undefined, size: Resolution | null): BoxCSS | null {
    if (!style) return null

    const full = joinFileBox({ box: style })
    const values = readCommon(full)
    const toWidth = (pixels: number) => `${Number((pixels / 19.2).toFixed(4))}cqw`
    const [width, height] = [toWidth(values.width), toHeight(values.height)]

    let box = ""
    let frame = ""
    full.split(";").forEach((part) => {
        const colon = part.indexOf(":")
        const key = part.slice(0, colon).trim()
        if (colon < 1 || NOT_DRAWN.includes(key)) return

        const css = `${key}:${part.slice(colon + 1).replace(/(-?\d*\.?\d+)px/g, (_text, pixels) => toHeight(Number(pixels)))};`
        if (BOX_KEYS.includes(key)) box += css
        else frame += css
        // the color has the same corners
        if (key === "border-radius") box += css
    })

    let frameSize = "width:100%;height:100%;"
    if (size && isContained(fit)) {
        // the border is outside of the picture, and both fit in the box
        const border = toHeight(values.borderWidth * 2)
        const ratio = Number((size.width / size.height).toFixed(6))
        frameSize = `width:calc(min(${width} - ${border}, (${height} - ${border}) * ${ratio}) + ${border});height:calc(min(${height} - ${border}, (${width} - ${border}) / ${ratio}) + ${border});`
    }

    return {
        screen: "container-type:size;overflow:hidden;",
        box: `${box}position:absolute;left:${toWidth(values.left)};top:${toHeight(values.top)};width:${width};height:${height};`,
        frame: `${frame}position:absolute;inset:0;margin:auto;box-sizing:border-box;overflow:hidden;${frameSize}`
    }
}
