<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Show } from "../../../types/Show"
    import { activeEdit, dictionary, outputs } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getLayoutRef } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { getSelectedSlideIndexes } from "./backgroundTarget"
    import BackgroundTools from "./BackgroundTools.svelte"
    import ItemTools from "./ItemTools.svelte"
    import { canChangeShow } from "./setBackground"
    import SlideTools from "./SlideTools.svelte"
    import { backgroundTabOpen, tickedSlides } from "./tickedSlides"

    // The tools of a presentation: the tab of the selected item, Slide, Background and Common. The slot has the text controls.

    export let showId: string
    export let show: Show
    export let slideId: string
    /** the place in the arrangement */
    export let index: number
    /** also when it continues from a slide before */
    export let hasBackground = false
    export let isLocked = false

    $: target = { type: "show" as const, showId, slideId }
    $: items = show.slides[slideId]?.items || []

    // the slide is put on the screen
    $: liveKey = JSON.stringify(Object.values($outputs).map(({ out }) => (out?.slide?.id === showId && getLayoutRef(showId)[out.slide.index ?? -1]?.id === slideId ? [out.slide.index, out.refresh] : null)))

    // BACKGROUND

    let openTool = ""
    $: backgroundTabOpen.set(openTool === "background")
    onDestroy(() => backgroundTabOpen.set(false))

    $: isScripture = show.reference?.type === "scripture"
    // the ticked slides and the open one. Scripture always gets the same on all of it
    let backgroundIndexes: number[] | "all" = []
    $: backgroundIndexes = isScripture ? "all" : [$tickedSlides, $activeEdit, show] && getSelectedSlideIndexes(showId)
</script>

<ItemTools {target} {items} middle={translateText("tools.slide", $dictionary)} customFonts={show.settings?.customFonts || []} {isLocked} {liveKey} canPasteToAll bind:openTool>
    <slot />

    <svelte:fragment slot="middle" let:chosen let:pick let:order>
        <SlideTools {showId} {show} {slideId} {index} {items} {chosen} {hasBackground} disabled={isLocked} on:pick={(e) => pick(e.detail)} on:order={(e) => order(e.detail)} />
    </svelte:fragment>

    <BackgroundTools slot="background" {showId} layout="slides" indexes={backgroundIndexes} openIndex={index} {isScripture} disabled={isLocked || !canChangeShow(show)}>
        <p class="for" slot="for">
            {#if isScripture}
                <T id="present.for_scripture" />
            {:else if backgroundIndexes.length > 1}
                {translateText("present.for_slides", $dictionary, [backgroundIndexes.length.toString()])}
            {:else}
                <T id="present.for_slide" />
            {/if}
        </p>
    </BackgroundTools>
</ItemTools>

<style>
    .for {
        white-space: normal;
        font-size: 0.85em;
    }
</style>
