// The lyrics page shows every part of a song once, however many times it is sung.
// The song itself is a plain text with every part written out in the order it is sung.

export interface SongPart {
    /** without any number, like "Verse" */
    name: string
    /** the words of each slide */
    slides: string[]
}

export interface SongPage {
    parts: SongPart[]
    /** indexes of "parts", in the order they are sung */
    order: number[]
}

interface ReadPart extends SongPart {
    /** the number written after the name: 2 in "Verse 2" */
    number: number
}

const BRACKETS = /^\[([^\]]+)\]$/
const TEXTBOX = /^\[#\d+(:[^\]]+)?\]/
const NUMBERED = /^(.*\D)\s*(\d+)$/
/** an invisible mark at the end of a line of lyrics that looks like a part name */
const NOT_A_NAME = "\u200b"

type IsPartName = (name: string) => boolean

function splitNumber(name: string, isPartName: IsPartName) {
    const match = name.match(NUMBERED)
    const base = match?.[1].trim() || ""
    if (match && base && isPartName(base)) return { name: base, number: Number(match[2]) }
    return { name, number: 0 }
}

function readPartName(line: string, isPartName: IsPartName) {
    const text = line.trim()

    if (TEXTBOX.test(text)) return null
    const inBrackets = text.match(BRACKETS)
    if (inBrackets) return splitNumber(inBrackets[1].trim(), isPartName)

    // "Chorus", "Verse 2" or "Bridge:" on a line of its own
    const plain = splitNumber(text.replace(/\s*:$/, ""), isPartName)
    return isPartName(plain.name) ? plain : null
}

/** Reads the parts in the order they are written. An empty line starts a new slide. */
export function readParts(text: string, isPartName: IsPartName = () => false): ReadPart[] {
    const parts: ReadPart[] = []
    let slide: string[] = []

    const endSlide = () => {
        if (slide.length) parts[parts.length - 1].slides.push(slide.join("\n"))
        slide = []
    }

    const lines = text.replaceAll("\r", "").split("\n")
    lines.forEach((line, i) => {
        if (!line.trim()) {
            endSlide()
            // a single space after the name is a slide without any words
            const previous = lines[i - 1]
            if (line.length && previous?.trim() && readPartName(previous, isPartName)) parts[parts.length - 1].slides.push("")
            return
        }

        const partName = slide.length ? null : readPartName(line, isPartName)
        if (partName) {
            parts.push({ ...partName, slides: [] })
            return
        }

        if (!parts.length) parts.push({ name: "", number: 0, slides: [] })
        slide.push(line.replaceAll(NOT_A_NAME, "").trimEnd())
    })
    endSlide()

    return parts
}

const isSamePart = (a: SongPart, b: SongPart) => a.name === b.name && a.slides.join("\n\n") === b.slides.join("\n\n")
const hasWords = (part: SongPart) => part.slides.some((slide) => slide.trim())

/** Parts that are written twice, or just mentioned again by their name, are the same part sung again. */
function joinRepeats(written: ReadPart[]): SongPage {
    const parts: SongPart[] = []
    const order: number[] = []

    const findByName = ({ name, number }: ReadPart) => {
        const sameName = parts.map((part, i) => ({ part, i })).filter(({ part }) => part.name === name && hasWords(part))
        return (number ? sameName[number - 1] : sameName[sameName.length - 1])?.i ?? -1
    }

    written.forEach((part) => {
        const existing = part.name && !part.slides.length ? findByName(part) : parts.findIndex((a) => isSamePart(a, part))
        if (existing < 0) parts.push({ name: part.name, slides: part.slides })
        order.push(existing < 0 ? parts.length - 1 : existing)
    })

    return { parts, order }
}

/** Reads a song that has every part written out in the order it is sung. */
export function readSong(songText: string): SongPage {
    return joinRepeats(readParts(songText))
}

export function writeSong({ parts, order }: SongPage) {
    return order.map((i) => writePart(parts[i], parts[i].name)).join("\n\n")
}

function writePart({ slides }: SongPart, label: string) {
    const words = slides.map((slide) => slide || " ")
    if (!label) return words.join("\n\n")
    return `[${label}]\n${words.length ? words.join("\n\n") : " "}`
}

/** "Verse 1", "Verse 2", but only "Bridge" if there is just one. */
export function getPartLabels(parts: SongPart[], addNumbers = true) {
    return parts.map(({ name }, i) => {
        if (!addNumbers || !name || parts.filter((a) => a.name === name).length < 2) return name
        return `${name} ${parts.slice(0, i + 1).filter((a) => a.name === name).length}`
    })
}

/** Known names, like "Chorus", are written without any brackets. */
export function writePage({ parts }: SongPage, isPartName: IsPartName = () => false, addNumbers = true) {
    const labels = getPartLabels(parts, addNumbers)
    return parts
        .map((part, i) => {
            const slides = part.slides.map((slide) => markLyrics(slide, isPartName))
            const text = writePart({ ...part, slides }, labels[i])
            return isPartName(part.name) ? text.replace(`[${labels[i]}]`, labels[i]) : text
        })
        .join("\n\n")
}

function markLyrics(slide: string, isPartName: IsPartName) {
    const [firstLine, ...lines] = slide.split("\n")
    return readPartName(firstLine, isPartName) ? [firstLine + NOT_A_NAME, ...lines].join("\n") : slide
}

/** The lines of the page that are the name of a part. */
export function getNameLines(pageText: string, isPartName: IsPartName) {
    const lines = pageText.split("\n")
    return lines.map((line, i) => !!line.trim() && !lines[i - 1]?.trim() && !!readPartName(line, isPartName))
}

/** How many times the parts on the page are sung, in the order they are written. */
export function countWrittenParts(pageText: string, page: SongPage, isPartName: IsPartName) {
    const repeats = countRepeats(page)
    return readParts(pageText, isPartName).map((part) => (part.slides.length ? repeats[page.parts.findIndex((a) => isSamePart(a, part))] || 0 : 0))
}

export function countRepeats({ parts, order }: SongPage) {
    return parts.map((_, i) => order.filter((a) => a === i).length)
}

/** Pairs of indexes that are in both lists, in the same order. Items with a higher weight are kept first. */
export function alignLists<T>(a: T[], b: T[], isSame: (first: T, second: T) => boolean, getWeight: (index: number) => number = () => 1): [number, number][] {
    const lengths = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
    let i = 0
    let j = 0
    for (i = a.length - 1; i >= 0; i--) {
        for (j = b.length - 1; j >= 0; j--) {
            const skip = Math.max(lengths[i + 1][j], lengths[i][j + 1])
            lengths[i][j] = isSame(a[i], b[j]) ? Math.max(lengths[i + 1][j + 1] + getWeight(i), skip) : skip
        }
    }

    const pairs: [number, number][] = []
    i = 0
    j = 0
    while (i < a.length && j < b.length) {
        if (isSame(a[i], b[j]) && lengths[i][j] === lengths[i + 1][j + 1] + getWeight(i)) pairs.push([i++, j++])
        else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++
        else j++
    }
    return pairs
}

/** Finds what the old parts have become: the same, or changed but still in the same place. */
function matchParts(previous: SongPage, newParts: SongPart[]) {
    const oldParts = previous.parts
    const repeats = countRepeats(previous)

    const matches = new Map<number, number>()
    const anchors = [...alignLists(oldParts, newParts, isSamePart, (i) => repeats[i]), [oldParts.length, newParts.length]]

    let oldStart = 0
    let newStart = 0
    anchors.forEach(([oldEnd, newEnd]) => {
        const oldGap = oldParts.slice(oldStart, oldEnd)
        const newGap = newParts.slice(newStart, newEnd)
        const isMoved = (part: SongPart, list: SongPart[]) => list.some((a) => isSamePart(a, part))

        if (oldGap.length === newGap.length) {
            oldGap.forEach((part, i) => {
                if (!isMoved(part, newParts) && !isMoved(newGap[i], oldParts)) matches.set(oldStart + i, newStart + i)
            })
        } else {
            alignLists(oldGap, newGap, (a, b) => a.name === b.name).forEach(([a, b]) => matches.set(oldStart + a, newStart + b))
        }

        if (oldEnd < oldParts.length) matches.set(oldEnd, newEnd)
        oldStart = oldEnd + 1
        newStart = newEnd + 1
    })

    return matches
}

/** Reads the page after it was changed, and keeps singing the parts in the same order as before. */
export function readPage(pageText: string, previous: SongPage, isPartName: IsPartName = () => false): SongPage {
    const isKnownName = (name: string) => isPartName(name) || previous.parts.some((part) => part.name === name)
    const written = joinRepeats(readParts(pageText, isKnownName))

    const matches = matchParts(previous, written.parts)
    if (isWholeSong(written, previous, matches)) return written

    const kept = new Set(matches.values())

    const order: number[] = []
    previous.order.forEach((oldPart, i) => {
        const part = matches.get(oldPart)
        if (part === undefined) return
        // removing the verse between two choruses should not sing the chorus twice in a row
        const wasNextTo = previous.order[i - 1] === oldPart
        if (order[order.length - 1] === part && !wasNextTo) return
        order.push(part)
    })

    // add what is new, right after the part it is written below
    const lastKept = written.order.reduce((last, part, i) => (kept.has(part) && written.order.indexOf(part) === i ? i : last), -1)
    let position = -1
    written.order.forEach((part, i) => {
        if (kept.has(part) && written.order.indexOf(part) === i) {
            position = order.indexOf(part)
            return
        }

        position = i > lastKept ? order.length : position + 1
        order.splice(position, 0, part)
    })

    return sortByOrder({ parts: written.parts, order })
}

/** Pasted lyrics often have every repeated part written out, and are already in the right order. */
function isWholeSong(written: SongPage, previous: SongPage, matches: Map<number, number>) {
    const writtenCount = countRepeats(written)
    const previousCount = countRepeats(previous)
    if ([...matches].every(([oldPart, part]) => writtenCount[part] >= previousCount[oldPart])) return true

    const isNewText = !written.parts.some((part) => previous.parts.some((a) => isSamePart(a, part)))
    return isNewText && written.order.length > written.parts.length
}

/** The parts are listed in the order they are first sung. */
function sortByOrder({ parts, order }: SongPage): SongPage {
    const sorted = [...new Set(order)]
    return { parts: sorted.map((i) => parts[i]), order: order.map((i) => sorted.indexOf(i)) }
}

/** Tidies the words: no extra spaces, a capital first letter, and no comma or full stop at the end of a line. */
export function cleanUpLyrics(text: string) {
    return text
        .replaceAll("\r", "")
        .split("\n")
        .map((line) => {
            if (!line.trim() || TEXTBOX.test(line.trim()) || BRACKETS.test(line.trim())) return line.trim()
            const words = line
                .trim()
                .replace(/\s+/g, " ")
                .replace(/\s*[.,;]+$/, (end) => (end.includes("...") ? "..." : ""))
            // chords like [C] can be placed before the first letter
            return words.replace(/^((?:\[[^\]]*\]|[^\p{L}\p{N}[])*)(\p{L})/u, (_, start: string, letter: string) => start + letter.toUpperCase())
        })
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
}
