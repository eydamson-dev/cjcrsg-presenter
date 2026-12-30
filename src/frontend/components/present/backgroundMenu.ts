import { get } from "svelte/store"
import type { Selected, SelectIds } from "../../../types/Main"
import { activeEdit, playerVideos, selected } from "../../stores"
import { arrayHasData } from "../helpers/array"
import { dropActions } from "../helpers/dropActions"
import { getLayoutRef, isSlideLocked } from "../helpers/show"
import { getBackgroundSource } from "./backgroundSource"
import { applyBackground, backgroundTarget, canUseBackground, getSelectedSlideIndexes, type BackgroundTarget } from "./backgroundTarget"

// the right-click entries for the things in the Media tab

const IDS: SelectIds[] = ["media", "player", "camera", "screen", "ndi", "omt", "blackmagic", "vdo", "background_color"]

const CARDS = ["#media_card", "#player_button", "#screen_card", "#camera_card", "#input_card", "#color_card"]

/** The item of a card. It's read from the card, so it's the one that was right-clicked, also when more are selected. */
function getCardItem(card: Element | null): Selected | null {
    // the list around the cards has its own menu
    if (!CARDS.some((a) => card?.classList.contains(a))) return null

    // a card is a SelectElem, or has one inside
    const elem = card?.matches(".selectElem") ? card : card?.querySelector(".selectElem")
    const id = IDS.find((a) => a === elem?.id)
    const data = elem?.getAttribute("data-item")
    // the same cards are used to choose something in pop-ups
    if (!id || !data || elem?.closest(".popup")) return null

    return { id, data: [JSON.parse(data)] }
}

function canAddToSlide(item: Selected, showId: string) {
    if (item.id === "background_color") return false
    // YouTube and Vimeo can't be on a slide
    if (item.id === "player" && get(playerVideos)[item.data[0]]?.type !== "website") return false

    const ref = getLayoutRef(showId)[get(activeEdit).slide ?? 0]
    return !!ref && !isSlideLocked(showId, ref.id)
}

/** The entries to put at the top of the menu of a card. Empty when there is nothing to use it for. */
export function getBackgroundMenu(card: Element | null): string[] {
    const target = get(backgroundTarget)
    const item = getCardItem(card)
    if (!item || !canUseBackground(target) || !getBackgroundSource(item)) return []

    // the other entries of the menu are for what is selected
    if (get(selected).id !== item.id || !arrayHasData(get(selected).data, item.data[0])) selected.set(item)

    return getEntries(target!, item)
}

function getEntries(target: NonNullable<BackgroundTarget>, item: Selected) {
    if (target.type === "song") return ["background_song"]
    if (target.type === "template") return ["background_template"]

    // without a show there is no slide to add to
    const add = target.showId && canAddToSlide(item, target.showId) ? ["background_add"] : []
    if (target.type === "scripture") return ["background_scripture", ...add]

    const all = getLayoutRef(target.showId).length > 1 ? ["background_all_slides"] : []
    return ["background_slides", ...all, ...add]
}

/** How many slides "background_slides" changes. */
export function getMenuSlideCount() {
    const target = get(backgroundTarget)
    return target?.type === "presentation" ? getSelectedSlideIndexes(target.showId).length : 1
}

export function useAsBackground(card: Element | null, scope: "ticked" | "all" = "ticked") {
    const item = getCardItem(card)
    if (item) applyBackground(getBackgroundSource(item), scope)
}

/** The same as dropping it on the slide. */
export function addToSlide(card: Element | null) {
    const item = getCardItem(card)
    if (!item) return

    // it only needs what was dragged
    dropActions.edit({ drag: item } as any)
}
