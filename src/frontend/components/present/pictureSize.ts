// the title, the names, the row of other outputs and the buttons
const OTHER_HEIGHT = 215
// the rest is for the words
const MAX_PART = 0.65
const MIN_HEIGHT = 120

/** The highest the picture of the main screen can be, so the buttons and some words fit below it. 0 if there is no room for a large picture. */
export function getMaxPictureHeight(panelHeight: number) {
    const height = Math.floor(panelHeight * MAX_PART - OTHER_HEIGHT)
    return height < MIN_HEIGHT ? 0 : height
}
