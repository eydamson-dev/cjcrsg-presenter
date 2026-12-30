import { uid } from "uid"
import type { BackgroundStyle, Media, Show, SlideData } from "../../../types/Show"
import { videoExtensions } from "../../values/extensions"
import type { BackgroundSource } from "./backgroundSource"
import { changeStyle, isSameStyle } from "./backgroundStyle"

// A background continues on the next slides, until one of them has its own or clears it. So when one slide is changed,
// the slides after it might need their own to keep what they show. This follows "updateOut" in showActions.ts.

export type ShowParts = Pick<Show, "layouts" | "media" | "slides">

/** A slide in the arrangement. The same slide can be there more than once. */
interface Place {
    slideId: string
    data: SlideData
    /** the data of a child slide is stored in its parent */
    parent: SlideData | null
}

/** What continues on the next slide: the id of the media, null when it was cleared, or undefined when nothing was set */
type Continuing = string | null | undefined

const CLEAR = "clear_background"
// a picture set on the slide itself, that is not in the media list of the show
const IMAGE = "image:"

/** In the same order as "getLayoutRef" */
function getPlaces(show: ShowParts, layoutId: string): Place[] {
    const places: Place[] = []
    show.layouts?.[layoutId]?.slides?.forEach((data) => {
        const slide = show.slides?.[data?.id]
        if (!slide) return

        places.push({ slideId: data.id, data, parent: null })
        // some old shows have a list in the list
        slide.children?.flat().forEach((childId) => {
            if (show.slides[childId]) places.push({ slideId: childId, data: data.children?.[childId] || {}, parent: data })
        })
    })
    return places
}

const getActions = (place: Place) => place.data.actions?.slideActions || []
const hasClear = (place: Place) => getActions(place).some((action) => action?.triggers?.includes(CLEAR))
const isPlayedOnce = (item: Media | undefined) => item?.loop === false || item?.videoType === "foreground"

function getContinuing(previous: Continuing, { data }: Place, clears: boolean, media: Show["media"]): Continuing {
    if (data.disabled) return previous
    if (data.background && isPlayedOnce(media[data.background])) return undefined
    if (clears) return null
    return data.background || previous
}

/** The id of the media a slide shows, also when the operator goes straight to it. */
function getShown(place: Place, continuing: Continuing, show: ShowParts): string | null {
    const image = show.slides[place.slideId].settings?.backgroundImage
    if (!place.data.background && image) return IMAGE + image

    const id = place.data.background || continuing
    return id && show.media[id] ? id : null
}

function getAllShown(places: Place[], show: ShowParts) {
    let continuing: Continuing
    return places.map((place) => {
        continuing = getContinuing(continuing, place, hasClear(place), show.media)
        return getShown(place, continuing, show)
    })
}

/** The background of each slide in the arrangement, as it is on the screen. */
export function getShownBackgrounds(show: ShowParts, layoutId: string): (Media | null)[] {
    return getAllShown(getPlaces(show, layoutId), show).map((shown) => {
        if (shown?.startsWith(IMAGE)) return { path: shown.slice(IMAGE.length) }
        return shown ? show.media[shown] : null
    })
}

/** Slides that are locked, by themselves or by their part, can't be changed. */
export function getUnlockedIndexes(show: ShowParts, layoutId: string, indexes: number[] | "all"): number[] {
    return getPlaces(show, layoutId).flatMap(({ slideId, parent }, i) => {
        if (indexes !== "all" && !indexes.includes(i)) return []
        return show.slides[slideId].locked || (parent && show.slides[parent.id]?.locked) ? [] : [i]
    })
}

/** Changes the background of these slides in the arrangement, and every other slide keeps the one it had. The show itself is not changed. */
export function changeBackgrounds(show: ShowParts, layoutId: string, indexes: number[], source: BackgroundSource): ShowParts {
    const changed: ShowParts = structuredClone({ layouts: show.layouts, media: show.media || {}, slides: show.slides })
    const places = getPlaces(changed, layoutId)
    const targets = new Set(indexes.filter((i) => places[i]))
    if (!targets.size) return changed

    const targetIds = new Set([...targets].map((i) => places[i].slideId))
    const shownBefore = Object.keys(changed.layouts).map((id) => {
        const layoutPlaces = id === layoutId ? places : getPlaces(changed, id)
        return { id, places: layoutPlaces, shown: getAllShown(layoutPlaces, changed) }
    })

    // the picture of a slide itself is the same everywhere the slide is used
    const removedImages = new Set<string>()
    targetIds.forEach((slideId) => {
        const { settings } = changed.slides[slideId]
        if (!settings?.backgroundImage) return

        const isUsedElsewhere = shownBefore.some((layout) => layout.places.some((place, i) => place.slideId === slideId && !(layout.id === layoutId && targets.has(i))))
        // a picture in the arrangement is shown instead of it
        if (source.type === "media" && isUsedElsewhere) return

        delete settings.backgroundImage
        removedImages.add(slideId)
    })

    const newId = source.type === "media" ? addBackgroundMedia(changed.media, source.media) : null
    shownBefore.forEach((layout) => {
        const isActive = layout.id === layoutId
        if (!isActive && !layout.places.some(({ slideId }) => removedImages.has(slideId))) return
        writeBackgrounds(changed, layout.places, layout.shown, isActive ? targets : new Set(), newId)
    })

    targetIds.forEach((slideId) => {
        const slide = changed.slides[slideId]
        slide.settings = { ...slide.settings, ownBackground: true }
        // a picture keeps the color behind it
        if (source.type === "color") slide.settings.color = source.color
        else if (source.type === "none") delete slide.settings.color
    })

    return changed
}

/** What can be changed on a background without choosing another one. "loop" is only used for video files. */
export type BackgroundChange = BackgroundStyle & { loop?: boolean }

/** Changes the style of every background these slides show, and every other slide keeps the one it had. Null if they show none. The show itself is not changed. */
export function changeBackgroundStyle(show: ShowParts, layoutId: string, indexes: number[], { loop, ...change }: BackgroundChange): ShowParts | null {
    const places = getPlaces(show, layoutId)
    const shown = getAllShown(places, { ...show, media: show.media || {} })
    const shownIds = [...new Set(indexes.flatMap((i) => shown[i] || []))]
    if (!shownIds.length) return null

    let changed = show
    shownIds.forEach((id) => {
        const { fromTemplate, style, ...media }: Media = id.startsWith(IMAGE) ? getImage(id) : show.media[id]
        const newStyle = changeStyle(style, change)
        if (newStyle) Object.assign(media, { style: newStyle })
        if (loop !== undefined && isVideoFile(media)) media.loop = loop

        const targets = places.flatMap((_, i) => (shown[i] === id && indexes.includes(i) ? [i] : []))
        changed = changeBackgrounds(changed, layoutId, targets, { type: "media", media })
    })

    removeUnusedMedia(changed, shownIds)
    return changed
}

export function isVideoFile({ type, path }: Media) {
    return type ? type === "video" : videoExtensions.includes(path?.split(".").pop()?.toLowerCase() || "")
}

/** Each step of a slider would leave one behind. */
function removeUnusedMedia(show: ShowParts, ids: string[]) {
    const used = JSON.stringify([show.layouts, show.slides])
    ids.forEach((id) => {
        if (!used.includes(JSON.stringify(id))) delete show.media[id]
    })
}

/** Writes as little as possible: nothing where it already continues from the slide before. */
function writeBackgrounds(show: ShowParts, places: Place[], shownBefore: (string | null)[], targets: Set<number>, newId: string | null) {
    let continuing: Continuing

    places.forEach((place, i) => {
        if (targets.has(i)) {
            delete place.data.background
            if (newId) {
                removeClear(place)
                const hasImage = !!show.slides[place.slideId].settings?.backgroundImage
                if (continuing !== newId || hasImage) setOwn(place, newId)
            } else if (continuing !== null) {
                // also needed on the first slide, or the background of the show before this one would stay
                addClear(place)
            }
        } else {
            const now = getShown(place, getContinuing(continuing, place, hasClear(place), show.media), show)
            const before = shownBefore[i]
            if (now !== before) {
                if (!before) addClear(place)
                else setOwn(place, before.startsWith(IMAGE) ? addBackgroundMedia(show.media, getImage(before)) : before)
            }
        }

        continuing = getContinuing(continuing, place, hasClear(place), show.media)
    })
}

function getImage(shown: string): Media {
    const path = shown.slice(IMAGE.length)
    return { path, name: path.split(/[\\/]/).pop() || path }
}

/** The data of a child slide might not be stored yet. */
function storeData({ slideId, data, parent }: Place) {
    if (parent) parent.children = { ...parent.children, [slideId]: data }
}

function setOwn(place: Place, mediaId: string) {
    place.data.background = mediaId
    storeData(place)
}

function addClear(place: Place) {
    if (hasClear(place)) return
    place.data.actions = { ...place.data.actions, slideActions: [...getActions(place), { id: uid(), triggers: [CLEAR], actionValues: { [CLEAR]: {} } }] }
    storeData(place)
}

function removeClear(place: Place) {
    const { actions } = place.data
    if (!actions) return

    // old shows
    delete actions.clearBackground
    if (!hasClear(place)) return
    actions.slideActions = getActions(place)
        .map((action) => (action?.triggers?.includes(CLEAR) ? { ...action, triggers: action.triggers.filter((trigger) => trigger !== CLEAR) } : action))
        .filter((action) => !action?.triggers || action.triggers.length)
}

/** Returns the id of the media, and adds it if the show doesn't have it yet. */
function addBackgroundMedia(media: Show["media"], item: Media) {
    const existing = Object.keys(media).find((id) => isSameBackground(media[id], item))
    if (existing) return existing

    const id = uid(5)
    media[id] = structuredClone(item)
    return id
}

/** The same file can also be in the show in another way, like a video that is played once with sound. */
function isSameBackground(a: Media | undefined, b: Media) {
    if (!a || a.fromTemplate || (a.path || a.id) !== (b.path || b.id)) return false
    if ((a.cameraGroup || "") !== (b.cameraGroup || "") || (a.type && b.type && a.type !== b.type)) return false
    if (isPlayedOnce(a) !== isPlayedOnce(b) || (a.muted !== false) !== (b.muted !== false)) return false
    if (!isSameStyle(a.style, b.style)) return false
    return !b.videoType || a.videoType === b.videoType
}

/** The disabled slides at the start, and the first one that is shown. A disabled slide passes nothing on, so they need the same. */
function getStartLength(places: Place[]) {
    const shown = places.findIndex(({ data }) => !data.disabled)
    return shown < 0 ? places.length : shown + 1
}

/** The background of a whole song is stored on its first slide. It stays there when another part becomes the first one. */
export function keepSongBackground(oldSlides: SlideData[], newSlides: SlideData[], oldShowSlides: Show["slides"], newShowSlides = oldShowSlides, media: Show["media"] = {}): SlideData[] {
    const toPlaces = (layoutSlides: SlideData[], slides: Show["slides"]) => getPlaces({ layouts: { song: { name: "", notes: "", slides: layoutSlides } }, slides, media: {} }, "song")
    const isSet = (place: Place) => !!place.data.background || hasClear(place)

    const slides = structuredClone(newSlides)
    const oldPlaces = toPlaces(oldSlides, oldShowSlides)
    const start = getStartLength(oldPlaces)

    // a video that is played once does not continue, so every slide has its own
    const enabled = oldPlaces.filter(({ data }) => !data.disabled)
    const everywhere = enabled[0]?.data.background || ""
    if (everywhere && enabled.every(({ data }) => data.background === everywhere) && (isPlayedOnce(media[everywhere]) || oldPlaces.length > start)) {
        toPlaces(slides, newShowSlides).forEach((place) => {
            removeClear(place)
            setOwn(place, everywhere)
        })
        return slides
    }

    // a slide that was disabled after the background was chosen leaves the next one without any
    const [first, ...others] = oldPlaces.slice(0, start).filter(isSet)
    const isWholeSong = !!first && others.every(({ data }) => (data.background || "") === (first.data.background || "")) && !oldPlaces.slice(start).some(isSet)
    if (!isWholeSong) return slides

    const places = toPlaces(slides, newShowSlides)
    places.forEach((place) => {
        delete place.data.background
        removeClear(place)
    })
    places.slice(0, getStartLength(places)).forEach((place) => (first.data.background ? setOwn(place, first.data.background) : addClear(place)))
    return slides
}
