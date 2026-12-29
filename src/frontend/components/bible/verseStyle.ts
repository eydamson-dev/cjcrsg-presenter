// the numbers in the built-in scripture templates (createData.ts), too small and gray to read from the back of the room
const BUILT_IN = /^font-size: ?(\d+)px;color: ?rgb\(255 255 255 \/ 0\.6\);(text-shadow:0px 0px 0px #000000;)?$/
const LARGER = 1.3

/** The style of the verse numbers in a template: the built-in one is made larger, raised, and gets the color of the verse. A style the user made stays. */
export function getNumberStyle(style = "") {
    const size = Number(style.trim().match(BUILT_IN)?.[1])
    // not "vertical-align", because that makes the line higher
    return size ? `font-size: ${Math.round(size * LARGER)}px;position: relative;top: -0.35em;` : style
}

/** Each verse starts on its own line, until the user turns it off. */
export function areVersesOnOwnLines(settings: { versesOnIndividualLines?: boolean }) {
    return settings.versesOnIndividualLines ?? true
}
