import type { Item, Line } from "../../../types/Show"
import { sanitizeHtml } from "../../utils/sanitize"
import { PRECISION } from "../edit/scripts/autosize"
import { getItemStyle, getStyles } from "../helpers/style"

/** The smallest letters for several verses, as a part of the size in the template. When they do not fit, the verses are split. */
export const SMALLEST_LETTERS = 0.75

/** The size on the screen is searched in steps, and can end this much (px) below the largest one that fits. */
export const SIZE_STEP = PRECISION + 1

const DEFAULT_LETTERS = 100
const FONT = "CMGSans"

// these have to be the same as in Zoomed.svelte (.item) and TextboxLines.svelte (.align, .lines, .break)
const BOX_STYLE = `font-family: ${FONT};font-size: ${DEFAULT_LETTERS}px;line-height: 1.1;border: 0px solid;width: 400px;height: 150px;`
const ALIGN_STYLE = "height: 100%;display: flex;align-items: flex-start;justify-content: center;"
const LINES_STYLE = "width: 100%;display: flex;flex-direction: column;"
const LINE_STYLE = "width: 100%;font-size: 0;overflow-wrap: break-word;white-space: pre-wrap;"
const TITLE_STYLE = "display: inline-block;width: 100%;font-weight: 600;"

export const isTextBox = (item: Item) => (item.type || "text") === "text" && !!item.lines?.length

/** Tells if the text of each text box is not higher than the box, with letters of "ratio" times their own size, and "extra" px larger. */
export function fitsOnScreen(items: Item[], ratio: number, extra = 0) {
    const screen = createElement("position: fixed;top: 0;left: 0;width: 1920px;height: 1080px;overflow: hidden;visibility: hidden;pointer-events: none;z-index: -1;")
    screen.setAttribute("aria-hidden", "true")

    const boxes = items.filter(isTextBox).map((item) => {
        const box = createElement(`${BOX_STYLE}${getItemStyle(item.style)};position: absolute;display: block;`)
        const align = createElement(ALIGN_STYLE)
        const lines = createElement(`${LINES_STYLE}gap: ${Number(item.specialStyle?.lineGap) || 0}px;`)

        lines.append(...item.lines!.map((line) => createLine(line, ratio, extra)))
        align.append(lines)
        box.append(align)
        screen.append(box)
        return { align, lines }
    })

    document.body.append(screen)
    try {
        return boxes.every(({ align, lines }) => lines.offsetHeight <= align.clientHeight)
    } finally {
        screen.remove()
    }
}

function createLine(line: Line, ratio: number, extra: number) {
    const elem = createElement(`${LINE_STYLE}${line.align || ""}`)

    const texts = line.text?.length ? line.text : [{ value: "", style: "" }]
    texts.forEach((text) => {
        const size = Number(getStyles(text.style, true)["font-size"]) || DEFAULT_LETTERS
        const span = createElement(`${text.style || ""};font-size: ${extra ? Math.min(size, size * ratio + extra) : size * ratio}px;`, "span")
        span.innerHTML = sanitizeHtml((text.value || "").replaceAll("\n", "<br>") || "<br>")
        span.querySelectorAll(".undertitle").forEach((title) => title.setAttribute("style", `${TITLE_STYLE}${title.getAttribute("style") || ""}`))
        elem.append(span)
    })

    return elem
}

function createElement(style: string, tag = "div") {
    const elem = document.createElement(tag)
    elem.setAttribute("style", style)
    return elem
}

/** Text can only be measured when its font is loaded. */
export async function loadFonts() {
    try {
        await Promise.all([document.fonts.load(`80px ${FONT}`), document.fonts.load(`bold 80px ${FONT}`)])
    } catch (err) {
        console.error("Could not load the font:", err)
    }
}
