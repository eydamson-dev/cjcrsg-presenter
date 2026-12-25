import { alignLists } from "./songPage"

export interface LiveRow {
    id: string
    text: string
}

/** Where a slide is after slides were added, removed, moved or rewritten. Returns -1 if there are no slides left. */
export function findMovedIndex(previous: LiveRow[], rows: LiveRow[], index: number) {
    const isSame = (a: LiveRow, b: LiveRow) => a.id === b.id || (!!a.text && a.text === b.text)
    const pairs = alignLists(previous, rows, isSame)

    const match = pairs.find(([from]) => from === index)
    if (match) return match[1]

    // the slide itself is changed, so use its distance from the closest slide that is still the same
    const [fromBefore, before] = [...pairs].reverse().find(([from]) => from < index) || [-1, -1]
    const after = pairs.find(([from]) => from > index)?.[1] ?? rows.length
    const moved = Math.min(before + index - fromBefore, after - 1)
    return Math.min(Math.max(0, moved), rows.length - 1)
}
