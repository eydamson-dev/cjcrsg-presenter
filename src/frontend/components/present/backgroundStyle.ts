import type { MediaStyle } from "../../../types/Main"
import type { Resolution } from "../../../types/Settings"
import type { BackgroundStyle } from "../../../types/Show"

// How a background looks in one song, slide or template. The style of the file is in the "media" store and changes the
// picture everywhere, this one is laid over it. The only place that knows what a style looks like.

/** The name is also the end of the key of its text. */
export const LOOKS = [
    { name: "normal", filter: "" },
    { name: "warm", filter: "sepia(.35) saturate(1.4)" },
    { name: "golden", filter: "sepia(.6) saturate(1.8) hue-rotate(-10deg)" },
    { name: "cool", filter: "saturate(.7) hue-rotate(18deg) brightness(1.03)" },
    { name: "night", filter: "brightness(.5) saturate(.65) hue-rotate(18deg) contrast(1.1)" },
    { name: "vivid", filter: "saturate(1.8) contrast(1.1)" },
    { name: "dramatic", filter: "contrast(1.45) saturate(.75)" },
    { name: "faded", filter: "contrast(.75) saturate(.6) brightness(1.1)" },
    { name: "vintage", filter: "sepia(.5) contrast(.85) saturate(.8)" },
    { name: "sepia", filter: "sepia(1)" },
    { name: "black_and_white", filter: "grayscale(1)" }
]

export const SIZES = ["cover", "contain", "fill", "blur", "original"] as const

/** The lowest, the highest and the normal value */
export const STYLE_LIMITS = {
    x: [0, 100, 50],
    y: [0, 100, 50],
    dim: [0, 90, 0],
    opacity: [10, 100, 100],
    blur: [0, 40, 0],
    zoom: [100, 300, 100],
    contrast: [50, 150, 100],
    saturation: [0, 200, 100],
    speed: [0.1, 16, 1]
} as const

type NumberKey = keyof typeof STYLE_LIMITS

/** The style with the change, without the values that are the normal ones. Undefined if nothing is left. */
export function changeStyle(style: BackgroundStyle | undefined, change: BackgroundStyle = {}): BackgroundStyle | undefined {
    // a background on the screen can have a text here, from the style of the file
    const all: BackgroundStyle = { ...(typeof style === "object" ? style : {}), ...change }
    const changed: BackgroundStyle = {}

    // always in the same order, so two of them can be compared
    if (all.size && SIZES.includes(all.size)) changed.size = all.size
    if (all.flipX) changed.flipX = true
    if (all.flipY) changed.flipY = true
    if (all.look && LOOKS.some(({ name, filter }) => filter && name === all.look)) changed.look = all.look
    Object.keys(STYLE_LIMITS).forEach((key) => {
        const [min, max, normal] = STYLE_LIMITS[key as NumberKey]
        const value = Math.min(max, Math.max(min, Number(all[key as NumberKey] ?? normal)))
        if (!isNaN(value) && value !== normal) changed[key as NumberKey] = value
    })

    return Object.keys(changed).length ? changed : undefined
}

export function isSameStyle(a: BackgroundStyle | undefined, b: BackgroundStyle | undefined) {
    return JSON.stringify(changeStyle(a)) === JSON.stringify(changeStyle(b))
}

/** Online players, websites and inputs always fill the slide. */
export function withoutPlace(style: BackgroundStyle | undefined) {
    return changeStyle(style, { size: undefined, x: undefined, y: undefined })
}

/** For the player that keeps the time of a video. Undefined is the speed of the file. */
export function getStyledSpeed(fileSpeed: string | undefined, style: BackgroundStyle | undefined): number | undefined {
    const speed = changeStyle(style)?.speed
    return speed ? (Number(fileSpeed) || 1) * speed : undefined
}

const round = (value: number) => Number(value.toFixed(4))
// a size for a slide of 1080 high, that is as large in a small preview
export const toHeight = (pixels: number) => `${round(pixels / 10.8)}cqh`

/** Lays the style of a song, slide or template over the one of the file. */
export function layBackgroundStyle(mediaStyle: MediaStyle, style: BackgroundStyle | undefined): MediaStyle {
    const own = changeStyle(style)
    if (!own) return mediaStyle

    const filter = [mediaStyle.filter, own.dim && `brightness(${(100 - own.dim) / 100})`, own.blur && `blur(${toHeight(own.blur)})`, own.contrast !== undefined && `contrast(${own.contrast / 100})`, own.saturation !== undefined && `saturate(${own.saturation / 100})`, LOOKS.find(({ name }) => name === own.look)?.filter]

    return {
        ...mediaStyle,
        filter: filter.filter(Boolean).join(" "),
        flipped: !!mediaStyle.flipped !== !!own.flipX,
        flippedY: !!mediaStyle.flippedY !== !!own.flipY,
        ...(own.size ? { fit: own.size } : {}),
        ...(own.speed ? { speed: String(getStyledSpeed(mediaStyle.speed, own)) } : {}),
        backgroundStyle: own
    }
}

// CSS

const getScale = (mediaStyle: MediaStyle, scale = 1) => `scale(${mediaStyle.flipped ? -scale : scale}, ${mediaStyle.flippedY ? -scale : scale})`

/** A blurred picture is a little larger, or its edges would be dark. */
const getBleed = (blur = 0) => round(1 + (blur * 4) / 1080)

const AUTO_PLACES = { "0% 0%": 0, "100% 100%": 100 }

/** Where the picture is in the element, and from where it is zoomed on the screen, as a flip also moves it to the other side. */
function getPlace(own: number | undefined, automatic: number, isFlipped: boolean) {
    const mirrored = (value: number) => (isFlipped ? 100 - value : value)
    // the chosen side is the one on the screen
    return own === undefined ? { inElement: automatic, onScreen: mirrored(automatic) } : { inElement: mirrored(own), onScreen: own }
}

/** For the picture or video. The size of the file is only needed for "original": undefined while it is not known yet, null if it can't be read. */
export function getPictureCSS(mediaStyle: MediaStyle, fileSize?: Resolution | null): string {
    const { fit, backgroundStyle: own } = mediaStyle
    const fitPosition = (fit === "cover" && mediaStyle.fitOptions?.fitPosition) || "center"
    const objectFit = !fit || fit === "blur" || fit === "original" ? "contain" : fit

    const box = `width: 100%;height: 100%;object-fit: ${objectFit};`
    const effects = `filter: ${mediaStyle.filter || ""};image-rendering: ${mediaStyle.rendering || "initial"};mix-blend-mode: ${mediaStyle.blend || "normal"};`
    if (!own) return `${box}object-position: ${fitPosition};${effects}transform: ${getScale(mediaStyle)};`

    // the place set for the output is only for its own size
    const automatic = own.size ? 50 : (AUTO_PLACES[fitPosition as keyof typeof AUTO_PLACES] ?? 50)
    const x = getPlace(own.x, automatic, !!mediaStyle.flipped)
    const y = getPlace(own.y, automatic, !!mediaStyle.flippedY)

    const zoom = (own.zoom || 100) / 100
    const bleed = getBleed(own.blur)
    const getMove = (place: number) => round((50 - place) * (zoom - 1) * bleed)
    const move = zoom > 1 ? `translate(${getMove(x.onScreen)}cqw, ${getMove(y.onScreen)}cqh) ` : ""
    const css = `${effects}transform: ${move}${getScale(mediaStyle, round(zoom * bleed))};`

    if (fit !== "original" || fileSize === null) return `${box}object-position: ${x.inElement}% ${y.inElement}%;${css}`
    if (!fileSize) return `${box}visibility: hidden;`

    // one dot of the picture is one dot of a slide of 1080 high
    const [width, height] = [toHeight(fileSize.width), toHeight(fileSize.height)]
    const left = `(100cqw - ${width}) * ${x.inElement / 100}`
    const top = `(100cqh - ${height}) * ${y.inElement / 100}`
    return `position: absolute;left: calc(${left});top: calc(${top});width: ${width};height: ${height};max-width: none;object-fit: contain;transform-origin: calc(50cqw - ${left}) calc(50cqh - ${top});${css}`
}

/** For the blurred copy that fills the space around the picture. */
export function getBackdropCSS(mediaStyle: MediaStyle, options = mediaStyle.fitOptions): string {
    const own = mediaStyle.backgroundStyle
    const { blurAmount, blurOpacity } = (own ? mediaStyle.fitOptions : options) || {}
    const amount = blurAmount ?? 6
    // chosen for the song itself: as bright as the picture. The opacity of the output would lay it over black
    const opacity = own?.size === "blur" ? 1 : blurOpacity || 0.3

    return `position: absolute;width: 100%;height: 100%;object-fit: cover;filter: ${mediaStyle.filter || ""} blur(${own ? toHeight(amount) : `${amount}px`}) opacity(${opacity});image-rendering: ${mediaStyle.rendering || "initial"};transform: ${getScale(mediaStyle, own ? getBleed((own.blur || 0) + Number(amount)) : 1)};`
}

/** For the element around it, which the sizes in the CSS of the picture follow. Nothing without a style. */
export function getFrameCSS(mediaStyle: MediaStyle): string {
    const own = mediaStyle.backgroundStyle
    return own ? `container-type: size;overflow: hidden;opacity: ${(own.opacity ?? 100) / 100};` : ""
}

/** For an element around something that is not a file, like YouTube, a website or a camera. It has to be in a frame. Nothing without a style. */
export function getElementCSS(style: BackgroundStyle | undefined): string {
    const laid = layBackgroundStyle({}, withoutPlace(style))
    if (!laid.backgroundStyle) return ""

    const zoom = (laid.backgroundStyle.zoom || 100) / 100
    return `position: absolute;inset: 0;filter: ${laid.filter};transform: ${getScale(laid, round(zoom * getBleed(laid.backgroundStyle.blur)))};`
}
