<script lang="ts">
    import type { Show, SlideData } from "../../../types/Show"
    import { outputs, showsCache, styles } from "../../stores"
    import { GetLayout } from "../helpers/get"
    import { getResolution } from "../helpers/output"
    import Slide from "../slide/Slide.svelte"

    // A large picture of one slide, drawn like the slides everywhere else. It only shows, nothing in it can be used.

    export let showId = ""
    export let index = 0
    /** for words that are not in a show, like a verse of the Bible */
    export let preview: { show: Show; layoutSlides: SlideData[] } | null = null

    $: show = preview?.show || $showsCache[showId]
    // not the cached one: it is a moment behind while a slider moves
    $: layoutSlides = preview?.layoutSlides || (show ? GetLayout(showId, show.settings?.activeLayout || "") : [])
    $: layoutSlide = layoutSlides[index]
    $: slide = show?.slides?.[layoutSlide?.id || ""]

    $: resolution = getResolution(null, { $outputs, $styles })

    // as large as fits
    let areaWidth = 0
    let areaHeight = 0
    $: width = Math.min(areaWidth, (areaHeight * resolution.width) / resolution.height)
</script>

<div class="area" bind:clientWidth={areaWidth} bind:clientHeight={areaHeight}>
    {#if show && slide && layoutSlide && width > 0}
        <div class="picture" style="width: {width}px;" inert>
            <Slide {showId} {slide} {show} {layoutSlides} {layoutSlide} {index} color={layoutSlide.color || null} columns={1} noQuickEdit centerPreview fullImage />
        </div>
    {/if}
</div>

<style>
    .area {
        position: absolute;
        inset: 0;
        display: flex;
        justify-content: center;
        align-items: flex-start;
        overflow: hidden;
    }

    /* only the picture, without the name and the number of the slide */
    .picture :global(.selectElem > .label),
    .picture :global(.group_box) {
        display: none;
    }
    .picture :global(.main) {
        padding: 0;
    }
    .picture :global(.slide.disabled) {
        opacity: 1;
    }
    .picture :global(.selectElem) {
        outline: none !important;
    }
</style>
