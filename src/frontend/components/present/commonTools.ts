import type { Resolution } from "../../../types/Settings"
import type { Show } from "../../../types/Show"
import { addOpacityToGradient, getGradientOpacity, parseShadowValue } from "../edit/scripts/edit"
import { addStyleString } from "../edit/scripts/textStyle"
import { hexToRgb } from "../helpers/color"
import { getStyles } from "../helpers/style"
import { readColor as readFilter, setColor as setFilter } from "./colorTools"
import { toHexColor } from "./textColors"

// The tools of the Common tab, for the CSS text of one box. Songs, slides and files share them.
// Values are the ones that are shown: percent for a strength, degrees for a turn, and pixels for the rest.

export interface CommonValues {
    /** "#1862AB", or an older gradient */
    behindColor: string
    behindStrength: number
    behindBlur: number
    opacity: number
    space: number
    borderColor: string
    borderStrength: number
    borderWidth: number
    borderLine: string
    corners: number
    shadowColor: string
    shadowStrength: number
    shadowSoft: number
    shadowSize: number
    shadowX: number
    shadowY: number
    shadowInside: boolean
    flipX: boolean
    flipY: boolean
    rotate: number
    tilt: number
    perspective: number
    left: number
    top: number
    width: number
    height: number
    /** percent of the size when the tab was opened */
    size: number
}

export type CommonTool = "behind" | "border" | "shadow"
export type PlaceTool = "fit" | "stretch" | "center" | "centerX" | "centerY"

type ValueKey = Exclude<keyof CommonValues, "flipX" | "flipY">
/** What has no value of its own: a whole part of the style, or all of the CSS */
type TextChange = { key: "style"; name: "backdrop-filter" | "shape-outside"; value: string } | { key: "css"; value: string }
export type CommonChange = { [K in ValueKey]: { key: K; value: CommonValues[K]; keepShape?: boolean } }[ValueKey] | TextChange | { key: "quick"; tool: CommonTool; name: string } | { key: "turn"; by: number } | { key: "flip"; axis: "X" | "Y" } | { key: "place"; to: PlaceTool; slide?: Resolution } | { key: "paste"; copied: string } | { key: "reset" }

/** The ends of the sliders. An older value can be larger: it's kept until its slider is moved. */
export const COMMON_LIMITS = {
    behindStrength: { min: 0, max: 100 },
    behindBlur: { min: 0, max: 40 },
    opacity: { min: 0, max: 100 },
    space: { min: 0, max: 150 },
    borderStrength: { min: 0, max: 100 },
    borderWidth: { min: 0, max: 40 },
    corners: { min: 0, max: 200 },
    shadowStrength: { min: 0, max: 100 },
    shadowSoft: { min: 0, max: 150 },
    shadowSize: { min: 0, max: 60 },
    shadowX: { min: -80, max: 80 },
    shadowY: { min: -80, max: 80 },
    size: { min: 40, max: 120 },
    rotate: { min: -180, max: 180 },
    tilt: { min: -80, max: 80 },
    perspective: { min: 0, max: 100 }
}

/** In the order of the buttons */
export const QUICK_LOOKS: { [tool in CommonTool]: { [name: string]: Partial<CommonValues> } } = {
    behind: {
        none: { behindStrength: 0, behindBlur: 0 },
        dark: { behindColor: "#000000", behindStrength: 65 },
        light: { behindColor: "#FFFFFF", behindStrength: 35 },
        blue: { behindColor: "#1862AB", behindStrength: 65 }
    },
    border: {
        none: { borderWidth: 0 },
        thin: { borderWidth: 4 },
        thick: { borderWidth: 14 }
    },
    shadow: {
        none: { shadowSoft: 0, shadowSize: 0, shadowX: 0, shadowY: 0 },
        soft: { shadowSoft: 60, shadowSize: 6, shadowX: 0, shadowY: 0 },
        strong: { shadowSoft: 110, shadowSize: 34, shadowX: 0, shadowY: 0 }
    }
}

interface Color {
    color: string
    strength: number
}
// what a tool starts with
const BEHIND: Color = { color: "#000000", strength: 65 }
const BORDER: Color = { color: "#FFFFFF", strength: 100 }
const SHADOW: Color = { color: "#000000", strength: 80 }

// places and sizes are stored for a slide of this size, and stretched to the real one
const SLIDE = { width: 1920, height: 1080 }
// of a box without any style, see "Zoomed.svelte"
const DEFAULT_BOX = { left: 0, top: 0, width: 400, height: 150 }
const BOX_KEYS = ["left", "top", "width", "height"] as const

const BEHIND_KEYS = ["background", "background-color"]
const BORDER_KEYS = ["border", "border-width", "border-style", "border-color"]
const LOOK_KEYS = [...BEHIND_KEYS, "backdrop-filter", "opacity", "padding", ...BORDER_KEYS, "border-radius", "box-shadow"]

const round = (value: number) => Math.round(value * 100) / 100 || 0
const toNumber = (value: string | undefined, normal = 0) => {
    const number = parseFloat(value || "")
    return isNaN(number) ? normal : round(number)
}
const px = (value: number) => `${round(value)}px`
const positive = (value: number) => Math.max(0, value)
const percent = (value: number) => Math.min(100, positive(value))

/** Null takes a style off. */
export function setStyles(style: string, changes: { [key: string]: string | null }) {
    Object.entries(changes).forEach(([key, value]) => {
        if (value === null && getStyles(style)[key] === undefined) return
        style = addStyleString(style, [key, value])
    })
    return style === ";" ? "" : style
}
const removeStyles = (style: string, keys: string[]) => setStyles(style, Object.fromEntries(keys.map((key) => [key, null])))

// READ

/** "opened" is the style from when the tab was opened, and "" for a box that had none. */
export function readCommon(style: string | undefined, opened = style): CommonValues {
    const styles = getStyles(style)
    const behind = readBehind(styles)
    const border = readBorder(styles)
    const shadow = readShadow(styles)
    const box = readBox(style)
    const getPart = (name: string, normal: number) => readPart(styles.transform, name, normal)

    return {
        behindColor: behind.color,
        behindStrength: behind.strength,
        behindBlur: readFilter(styles["backdrop-filter"] || "", "blur"),
        opacity: Math.round(toNumber(styles.opacity, 1) * 100),
        space: toNumber(styles.padding),
        borderColor: border.color,
        borderStrength: border.strength,
        borderWidth: border.width,
        borderLine: border.line,
        corners: toNumber(styles["border-radius"]),
        shadowColor: shadow.color,
        shadowStrength: shadow.strength,
        shadowSoft: shadow.soft,
        shadowSize: shadow.size,
        shadowX: shadow.x,
        shadowY: shadow.y,
        shadowInside: shadow.inside,
        flipX: getPart("scaleX", 1) < 0,
        flipY: getPart("scaleY", 1) < 0,
        rotate: toHalfTurn(getPart("rotate", 0)),
        tilt: toHalfTurn(getPart("rotateX", 0)),
        perspective: toPerspective(getPart("perspective", 0)),
        ...box,
        size: Math.round((box.width / readBox(opened).width) * 100)
    }
}

/** The name of the quick button that is lit, or "" when the values are on none of them. */
export function getQuickLook(values: CommonValues, tool: CommonTool) {
    // it can't be seen
    if (tool === "shadow" && !values.shadowStrength) return "none"
    const isNow = (look: Partial<CommonValues>) => Object.entries(look).every(([key, value]) => values[key as keyof CommonValues] === value)
    return Object.keys(QUICK_LOOKS[tool]).find((name) => isNow(QUICK_LOOKS[tool][name])) || ""
}

type Styles = { [key: string]: string }

const isGradient = (color: string | undefined) => !!color?.includes("gradient")

function readBehind(styles: Styles) {
    const color = isGradient(styles.background) ? styles.background : styles["background-color"] || styles.background
    return readColor(color, { ...BEHIND, strength: 0 })
}

export function readColor(value: string | undefined, normal: Color): Color {
    if (!value) return normal
    if (value === "transparent" || value === "none") return { ...normal, strength: 0 }
    if (isGradient(value)) return { color: value, strength: Math.round(getGradientOpacity(value) * 100) }

    // "#RRGGBBAA"
    const long = value.match(/^(#[\da-f]{6})([\da-f]{2})$/i)
    if (long) return { color: long[1].toUpperCase(), strength: Math.round((parseInt(long[2], 16) / 255) * 100) }

    const color = toHexColor(value)
    // a name, such as "red"
    if (!color) return { color: value, strength: 100 }

    const alpha = (value.startsWith("rgb") && value.match(/[\d.]+%?/g)?.[3]) || "1"
    return { color, strength: Math.round(parseFloat(alpha) * (alpha.endsWith("%") ? 1 : 100)) }
}

export function writeColor({ color, strength }: Color) {
    if (isGradient(color)) return addOpacityToGradient(color, strength / 100)
    if (strength >= 100 || !toHexColor(color)) return color
    const { r, g, b } = hexToRgb(toHexColor(color))
    return `rgb(${r} ${g} ${b} / ${strength / 100})`
}

const LINES = /\b(solid|dashed|dotted|double|groove|ridge|inset|outset|none|hidden)\b/

function readBorder(styles: Styles) {
    // "2px solid red" of an older item
    const [shortColor] = styles.border?.match(/#[\da-f]+|[a-z]+\([^)]*\)/i) || [""]
    const short = (styles.border || "").replace(shortColor, "")
    const shortLine = short.match(LINES)?.[0]
    const shortName = short.split(" ").find((part) => /^[a-z]+$/i.test(part) && !LINES.test(part))

    const line = (styles["border-style"] || shortLine || "solid").split(" ")[0]
    const width = toNumber(styles["border-width"] || short.match(/[\d.]+px/)?.[0])
    return { ...readColor(styles["border-color"] || shortColor || shortName, BORDER), line, width: line === "none" || line === "hidden" ? 0 : width }
}

// a comma that is not inside of a color
const NEXT_SHADOW = /,(?![^(]*\))/

function readShadow(styles: Styles) {
    const [own = ""] = (styles["box-shadow"] || "").split(NEXT_SHADOW)
    const parts = parseShadowValue(own)
    const isNumber = (part: string) => /^[-+.\d]/.test(part)
    const [x, y, soft, size] = parts.filter(isNumber).map((part) => toNumber(part))

    const color = parts.find((part) => !isNumber(part))
    return { ...readColor(color, SHADOW), x: x || 0, y: y || 0, soft: soft || 0, size: size || 0, inside: /\binset\b/i.test(own) }
}

function readBox(style: string | undefined) {
    const styles = getStyles(style)
    const box = { ...DEFAULT_BOX }
    BOX_KEYS.forEach((key) => {
        const number = toNumber(styles[key], box[key])
        const full = key === "left" || key === "width" ? SLIDE.width : SLIDE.height
        box[key] = styles[key]?.endsWith("%") ? (number / 100) * full : number
    })
    return { ...box, width: box.width || DEFAULT_BOX.width, height: box.height || DEFAULT_BOX.height }
}

// a slide with another shape stretches the stored height
const getStretch = (slide: Resolution) => (SLIDE.width * slide.height) / slide.width / SLIDE.height

/** The edges of a box as they are seen, also when it's turned or tilted. In the same pixels as the stored place. */
export function getSeenBox(style: string | undefined, slide: Resolution = SLIDE) {
    const box = readBox(style)
    const stretch = getStretch(slide)
    const { transform } = getStyles(style)
    const toRadians = (name: string) => (readPart(transform, name, 0) * Math.PI) / 180

    const turn = toRadians("rotate")
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
    const across = box.width * Math.abs(readPart(transform, "scaleX", 1))
    const down = box.height * stretch * Math.abs(readPart(transform, "scaleY", 1) * Math.cos(toRadians("rotateX")))

    const width = across * cos + down * sin
    const height = (across * sin + down * cos) / stretch
    return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height }
}

// CHANGE

/** Returns the new CSS text. "opened" is the style from when the tab was opened: Size counts from it, and Reset goes back to it. */
export function changeCommon(style: string | undefined, change: CommonChange, opened = style): string {
    const text = style || ""
    const now = readCommon(text)

    switch (change.key) {
        case "quick":
            return setQuickLook(text, change.tool, change.name)

        case "behindColor":
            return setBehind(text, chooseColor(change.value, { color: now.behindColor, strength: now.behindStrength }, BEHIND))
        case "behindStrength":
            return setBehind(text, { color: now.behindColor, strength: percent(change.value) })
        case "behindBlur":
            return setStyles(text, { "backdrop-filter": setFilter(getStyles(text)["backdrop-filter"] || "", "blur", change.value) || null })
        case "opacity":
            return setStyles(text, { opacity: change.value >= 100 ? null : String(percent(change.value) / 100) })
        case "space":
            return setStyles(text, { padding: change.value > 0 ? px(change.value) : null })

        case "borderColor":
            return setBorder(text, { color: chooseColor(change.value, { color: now.borderColor, strength: now.borderStrength }, BORDER), width: now.borderWidth ? undefined : QUICK_LOOKS.border.thin.borderWidth })
        case "borderStrength":
            return setBorder(text, { color: { color: now.borderColor, strength: percent(change.value) } })
        case "borderWidth":
            return setBorder(text, { width: positive(change.value) })
        case "borderLine":
            // there is no line to see without a border
            return setBorder(text, { line: change.value, width: now.borderWidth ? undefined : QUICK_LOOKS.border.thin.borderWidth })
        case "corners":
            return setStyles(text, { "border-radius": change.value > 0 ? px(change.value) : null })

        case "shadowColor": {
            const { color, strength } = chooseColor(change.value, { color: now.shadowColor, strength: now.shadowStrength }, SHADOW)
            return setShadow(text, { ...(hasShadow(now) ? {} : QUICK_LOOKS.shadow.soft), shadowColor: color, shadowStrength: strength })
        }
        case "shadowStrength":
            return setShadow(text, { shadowStrength: percent(change.value) })
        case "shadowSoft":
            return setShadow(text, { shadowSoft: positive(change.value) })
        case "shadowSize":
        case "shadowX":
        case "shadowY":
            return setShadow(text, { [change.key]: change.value })
        case "shadowInside":
            return setShadow(text, { ...(change.value && !hasShadow(now) ? QUICK_LOOKS.shadow.soft : {}), shadowInside: change.value })

        case "turn":
            return setTransform(text, { rotate: toDegrees(now.rotate + change.by) })
        case "rotate":
            return setTransform(text, { rotate: toDegrees(change.value) })
        case "tilt":
            return setTransform(text, { rotateX: toDegrees(change.value) })
        case "perspective":
            return setTransform(text, { perspective: change.value > 0 ? px(getDistance(change.value)) : null })
        case "flip": {
            const name = `scale${change.axis}`
            // it can also be stretched, so only turn it around
            const scale = -(readPart(getStyles(text).transform, name, 1) || 1)
            return setTransform(text, { [name]: scale === 1 ? null : String(scale) })
        }

        case "left":
        case "top":
            return setStyles(text, { [change.key]: px(change.value) })
        case "width":
        case "height": {
            const value = Math.max(1, change.value)
            if (!change.keepShape) return setStyles(text, { [change.key]: px(value) })

            const box = readBox(text)
            const scale = value / box[change.key]
            return writeBox(text, { width: box.width * scale, height: box.height * scale })
        }

        case "style":
            return setStyles(text, { [change.name]: change.value || null })
        case "css":
            return change.value
        case "size":
            return setSize(text, (readBox(opened).width * Math.max(1, change.value)) / 100)
        case "place":
            return setPlace(text, change.to, change.slide || SLIDE)

        case "paste":
            return pasteCommon(text, change.copied)
        case "reset": {
            const styles = getStyles(opened)
            return setStyles(setTransform(text, NO_TRANSFORM), Object.fromEntries(BOX_KEYS.map((key) => [key, styles[key] ?? null])))
        }
    }
}

/** A color with its own strength keeps that. A tool that is off gets the strength it starts with. */
function chooseColor(value: string, now: Color, start: Color): Color {
    const { color, strength } = readColor(value, { ...now, strength: 0 })
    return { color, strength: strength < 100 ? strength : now.strength || start.strength }
}

function setQuickLook(style: string, tool: CommonTool, name: string) {
    const look = QUICK_LOOKS[tool][name]
    if (!look) return style

    if (tool === "behind") {
        if (name === "none") return changeCommon(removeStyles(style, BEHIND_KEYS), { key: "behindBlur", value: 0 })
        return setBehind(style, { color: look.behindColor!, strength: look.behindStrength! })
    }
    if (tool === "border") return name === "none" ? removeStyles(style, BORDER_KEYS) : setBorder(style, { width: look.borderWidth })
    if (name === "none") return removeStyles(style, ["box-shadow"])
    return setShadow(style, { ...look, shadowStrength: readCommon(style).shadowStrength || SHADOW.strength })
}

function setBehind(style: string, color: Color) {
    const [key, other] = isGradient(color.color) ? ["background", "background-color"] : ["background-color", "background"]
    return setStyles(style, { [other]: null, [key]: writeColor(color) })
}

function setBorder(style: string, change: { color?: Color; width?: number; line?: string }) {
    const styles = getStyles(style)
    const now = readBorder(styles)
    // the sides can have their own values, so only write what is new or missing
    const line = change.line || (change.width && !now.width && /none|hidden/.test(now.line) ? "solid" : "")
    return setStyles(style, {
        border: null,
        "border-width": change.width === undefined ? styles["border-width"] || px(now.width) : px(change.width),
        "border-style": line || styles["border-style"] || now.line,
        "border-color": change.color ? writeColor(change.color) : styles["border-color"] || writeColor(now)
    })
}

type ShadowValues = Pick<CommonValues, "shadowColor" | "shadowStrength" | "shadowSoft" | "shadowSize" | "shadowX" | "shadowY" | "shadowInside">

const hasShadow = (values: ShadowValues) => !!(values.shadowSoft || values.shadowSize || values.shadowX || values.shadowY)

function setShadow(style: string, change: Partial<ShadowValues>) {
    const now = readCommon(style)
    const next = { ...now, ...change }
    // an older shadow is taken off by a color that can't be seen
    if (change.shadowStrength === undefined && !hasShadow(now)) next.shadowStrength ||= SHADOW.strength

    const color = writeColor({ color: next.shadowColor, strength: next.shadowStrength })
    const own = `${next.shadowInside ? "inset " : ""}${[next.shadowX, next.shadowY, next.shadowSoft, next.shadowSize].map(px).join(" ")} ${color}`
    const others = (getStyles(style)["box-shadow"] || "").split(NEXT_SHADOW).slice(1)
    return setStyles(style, { "box-shadow": [own, ...others.map((a) => a.trim())].join(", ") })
}

// TRANSFORM

// a new part gets its place in this order, so a flip never turns the other way around
const PARTS = ["perspective", "rotate", "rotateX", "scaleX", "scaleY"]
const NO_TRANSFORM = Object.fromEntries(PARTS.map((name) => [name, null]))

const getParts = (transform = "") => transform.match(/[a-z][a-z\d]*\((?:[^()]|\([^()]*\))*\)/gi) || []
const getName = (part: string) => part.slice(0, part.indexOf("("))

function readPart(transform: string | undefined, name: string, normal: number) {
    const part = getParts(transform).find((a) => getName(a) === name)
    return part ? toNumber(part.slice(name.length + 1), normal) : normal
}

/** Null takes a part off. All other parts stay. */
function setTransform(style: string, changes: { [name: string]: string | null }) {
    let parts: string[] = [...getParts(getStyles(style).transform)]

    Object.entries(changes).forEach(([name, value]) => {
        const index = parts.findIndex((part) => getName(part) === name)
        if (value === null) parts = parts.filter((part) => getName(part) !== name)
        else if (index > -1) parts[index] = `${name}(${value})`
        else parts.splice(getSpot(parts, name), 0, `${name}(${value})`)
    })

    // it only works for what comes after it
    const isFirst = (part: string) => getName(part) === "perspective"
    parts = [...parts.filter(isFirst), ...parts.filter((part) => !isFirst(part))]
    return setStyles(style, { transform: parts.join(" ") || null })
}

function getSpot(parts: string[], name: string) {
    const orders = parts.map((part) => PARTS.indexOf(getName(part)))
    const order = PARTS.indexOf(name)
    const before = orders.reduce((last, a, i) => (a > -1 && a < order ? i : last), -1)
    if (before > -1) return before + 1
    const after = orders.findIndex((a) => a > order)
    return after > -1 ? after : parts.length
}

/** Always between -180 and 180 */
function toHalfTurn(degrees: number) {
    if (Math.abs(degrees) <= 180) return degrees
    const turn = ((degrees % 360) + 360) % 360
    return round(turn > 180 ? turn - 360 : turn)
}
const toDegrees = (degrees: number) => (toHalfTurn(degrees) ? `${round(toHalfTurn(degrees))}deg` : null)

// CSS has the distance to the box: a shorter one gives more depth. The slider has the depth: from far away to near.
const FAR = 2600
const STEP = 20
const getDistance = (depth: number) => Math.max(1, FAR - depth * STEP)
const toPerspective = (distance: number) => (distance > 0 ? Math.max(1, Math.round((FAR - distance) / STEP)) : 0)

// PLACE

const writeBox = (style: string, box: Partial<typeof DEFAULT_BOX>) => setStyles(style, Object.fromEntries(Object.entries(box).map(([key, value]) => [key, px(value)])))

/** Around the middle of the box. It keeps the shape it has now. */
function setSize(style: string, width: number) {
    const now = readBox(style)
    const height = now.height * (width / now.width)
    return writeBox(style, { left: now.left + (now.width - width) / 2, top: now.top + (now.height - height) / 2, width, height })
}

function setPlace(style: string, to: PlaceTool, slide: Resolution) {
    let { width, height } = readBox(style)

    if (to === "fit" || to === "stretch") {
        const stretch = getStretch(slide)
        const full = { width: SLIDE.width, height: SLIDE.height * stretch }

        const { transform } = getStyles(style)
        const turn = (readPart(transform, "rotate", 0) * Math.PI) / 180
        const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
        const [scaleX, scaleY] = ["scaleX", "scaleY"].map((name) => Math.abs(readPart(transform, name, 1)) || 1)

        if (to === "fit") {
            const seen = { width: width * scaleX, height: height * stretch * scaleY }
            const scale = Math.min(full.width / (seen.width * cos + seen.height * sin), full.height / (seen.width * sin + seen.height * cos))
            width *= scale
            height *= scale
        } else {
            const isOnItsSide = sin > cos
            width = (isOnItsSide ? full.height : full.width) / scaleX
            height = (isOnItsSide ? full.width : full.height) / scaleY / stretch
        }
    }

    const left = (SLIDE.width - width) / 2
    const top = (SLIDE.height - height) / 2
    if (to === "centerX") return writeBox(style, { left })
    if (to === "centerY") return writeBox(style, { top })
    if (to === "center") return writeBox(style, { left, top })
    return writeBox(style, { left, top, width, height })
}

// COPY

/** Only what is in Common, without the place and size. */
export function copyCommon(style: string | undefined): string {
    const styles = getStyles(style)
    const look = LOOK_KEYS.filter((key) => styles[key]).map((key) => [key, styles[key]])
    const transform = getParts(styles.transform).filter((part) => PARTS.includes(getName(part)))
    return setStyles("", Object.fromEntries([...look, ...(transform.length ? [["transform", transform.join(" ")]] : [])]))
}

function pasteCommon(style: string, copied: string) {
    const styles = getStyles(copied)
    const look = Object.fromEntries(LOOK_KEYS.filter((key) => styles[key]).map((key) => [key, styles[key]]))
    const transform = getParts(styles.transform).map((part) => [getName(part), part.slice(part.indexOf("(") + 1, -1)])

    const cleared = setTransform(removeStyles(style, LOOK_KEYS), NO_TRANSFORM)
    return setTransform(setStyles(cleared, look), Object.fromEntries(transform))
}

// SEVERAL BOXES

/** The style of an item in the slides from when the tab was opened. Undefined when it was not there. */
export function getOpenedStyle(opened: Show["slides"] | undefined, slideId: string, index: number) {
    const item = opened?.[slideId]?.items?.[index]
    return item && (item.style || "")
}

const MOVING_KEYS = ["left", "top", "width", "height", "rotate"] as const

/** For many boxes at once. The tools show the values of the first one: when that is moved or turned, the others do the same from their own place. */
export function getBoxChange(change: CommonChange, first: string | undefined): (style: string | undefined, opened?: string) => string {
    if (change.key === "css") {
        // only what was typed, so what else is different between the boxes is kept
        const before = getStyles(first)
        const after = getStyles(change.value)
        const typed = Object.keys({ ...before, ...after }).filter((name) => before[name] !== after[name])
        const changes = Object.fromEntries(typed.map((name) => [name, after[name] ?? null]))
        return (style) => setStyles(style || "", changes)
    }

    const key = MOVING_KEYS.find((a) => a === change.key)
    if (!key) return (style, opened) => changeCommon(style, change, opened)

    const by = (change as { value: number }).value - readCommon(first)[key]
    return (style, opened) => changeCommon(style, { ...change, value: readCommon(style)[key] + by } as CommonChange, opened)
}

/** Changes with the same key right after each other are one step to undo, like when a slider is dragged. Empty for a press of a button. */
export function getUndoKey(change: CommonChange) {
    if (change.key === "style") return change.name
    return "value" in change && change.key !== "borderLine" && change.key !== "shadowInside" ? change.key : ""
}
