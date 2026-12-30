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

// how much of the slide a picture that is dropped on it takes up
const DROPPED_PART = 0.6

/** A box in the middle of the slide with the shape of the picture. 16:9 if the size of the picture is not known. */
export function getDroppedPictureBox(slide: { width: number; height: number }, picture: { width: number; height: number } | null) {
    const size = picture?.width && picture.height ? picture : { width: 16, height: 9 }
    const scale = Math.min((slide.width * DROPPED_PART) / size.width, (slide.height * DROPPED_PART) / size.height)
    const width = Math.round(size.width * scale)
    const height = Math.round(size.height * scale)

    return { left: Math.round((slide.width - width) / 2), top: Math.round((slide.height - height) / 2), width, height }
}
