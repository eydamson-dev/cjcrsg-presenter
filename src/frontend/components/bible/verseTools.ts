// The buttons of the "Verses" tab on the Bible page, from the settings of the scripture and back.

export interface VerseSettings {
    verseNumbers?: boolean
    versesOnIndividualLines?: boolean
    smartSplit?: boolean
    versesPerSlide?: number
    splitLongVerses?: boolean
    splitLongVersesSuffix?: boolean
    longVersesChars?: number
    longVersesTolerance?: number
    redJesus?: boolean
    jesusColor?: string
}

export const VERSES_PER_SLIDE = [1, 2, 3, 4]
export const JESUS_COLOR = "#FF4136"

const DEFAULT_PER_SLIDE = 3
const DEFAULT_LETTERS = 100

/** as low as 3, because of languages like Chinese */
export const LIMITS = { perSlide: [1, 100], splitAfter: [3, Infinity], tolerance: [0, 100] } as const

export function getVerseButtons(settings: VerseSettings) {
    const count = Number(settings.versesPerSlide) || DEFAULT_PER_SLIDE
    const isAutomatic = settings.smartSplit !== false

    return {
        numbers: settings.verseNumbers ? "show" : "hide",
        lines: settings.versesOnIndividualLines === false ? "same" : "new",
        /** "more" for a number that is on no button */
        perSlide: isAutomatic ? "auto" : VERSES_PER_SLIDE.includes(count) ? count : "more",
        count,
        long: settings.splitLongVerses ? "split" : "whole",
        letters: settings.splitLongVersesSuffix ? "show" : "hide",
        splitAfter: Number(settings.longVersesChars) || DEFAULT_LETTERS,
        tolerance: Number(settings.longVersesTolerance) || 0,
        red: settings.redJesus ? "on" : "off",
        redColor: settings.jesusColor || JESUS_COLOR
    }
}

export type VerseButton = Exclude<keyof ReturnType<typeof getVerseButtons>, "count">

/** What to store when a button is pressed, or a number is typed. Null if there is nothing to change. */
export function getVerseChange(button: VerseButton, value: string | number): VerseSettings | null {
    if (button === "numbers") return { verseNumbers: value === "show" }
    if (button === "lines") return { versesOnIndividualLines: value === "new" }
    if (button === "long") return { splitLongVerses: value === "split" }
    if (button === "letters") return { splitLongVersesSuffix: value === "show" }
    if (button === "red") return { redJesus: value === "on" }
    if (button === "redColor") return { jesusColor: String(value) }
    if (button === "perSlide" && value === "auto") return { smartSplit: true }

    const number = getNumber(value, LIMITS[button])
    if (number === null) return null
    if (button === "splitAfter") return { longVersesChars: number }
    if (button === "tolerance") return { longVersesTolerance: number }
    return { smartSplit: false, versesPerSlide: number }
}

function getNumber(value: string | number, [min, max]: readonly [number, number]) {
    const number = Math.round(Number(value))
    if (!String(value).trim() || !Number.isFinite(number)) return null
    return Math.max(min, Math.min(max, number))
}

const JESUS_WORDS = /<span class="wj"|<red|color: ?red;|!\{/

export const isJesusText = (text: unknown) => JESUS_WORDS.test(String(text || ""))

type Books = { chapters?: { verses?: { text?: unknown }[] }[] }[]
/** If the words of Jesus are marked anywhere in a Bible. */
export function hasJesusWords(books: Books | undefined) {
    return !!books?.some((book) => book?.chapters?.some((chapter) => chapter?.verses?.some((verse) => isJesusText(verse?.text))))
}
