// Pure helpers for the plain lyrics text used in the lyrics editor:
// parts start with a [Verse] line, and an empty line starts a new slide.

const PART_LINE = /^\[[^\]]+\]$/
const TEXTBOX_LINE = /^\[#\d+(:[^\]]+)?\]/

const isPartLine = (line: string) => PART_LINE.test(line.trim()) && !TEXTBOX_LINE.test(line.trim())

function getBlocks(text: string) {
    return text
        .replaceAll("\r", "")
        .split("\n\n")
        .map((block) => block.split("\n"))
        .filter((lines) => lines.some((line) => line.trim()))
        .map((lines) => {
            const start = lines.findIndex((line) => line.trim())
            const part = isPartLine(lines[start]) ? lines[start].trim() : ""
            return { part, lines: (part ? lines.slice(start + 1) : lines).filter((line) => line.trim()) }
        })
}

/** Slides with several text boxes can't be split by lines, as the lines belong to different boxes. */
export function hasMultipleTextboxes(text: string) {
    return text.split("\n").some((line) => TEXTBOX_LINE.test(line.trim()))
}

export function getLinesPerSlide(text: string) {
    return getBlocks(text).reduce((max, { lines }) => Math.max(max, lines.length), 0)
}

/** Joins the slides of each part, and splits them again with the given number of lines. */
export function setLinesPerSlide(text: string, linesPerSlide: number) {
    if (linesPerSlide < 1 || hasMultipleTextboxes(text)) return text

    const parts: { part: string; lines: string[] }[] = []
    getBlocks(text).forEach(({ part, lines }) => {
        if (part || !parts.length) parts.push({ part, lines: [...lines] })
        else parts[parts.length - 1].lines.push(...lines)
    })

    return parts
        .map(({ part, lines }) => {
            const slides: string[] = []
            for (let i = 0; i < lines.length; i += linesPerSlide) slides.push(lines.slice(i, i + linesPerSlide).join("\n"))
            if (!part) return slides.join("\n\n")
            // keep parts without any words, like [Break]
            return `${part}\n${slides.length ? slides.join("\n\n") : " "}`
        })
        .join("\n\n")
}
