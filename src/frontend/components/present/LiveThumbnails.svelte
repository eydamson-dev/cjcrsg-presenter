<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Show, SlideData } from "../../../types/Show"
    import { removeTagsAndContent } from "../../show/slides"
    import Icon from "../helpers/Icon.svelte"
    import { getGroupName } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import Slide from "../slide/Slide.svelte"
    import type { LiveSlide } from "./liveSlides"

    export let showId: string
    export let currentShow: Show
    export let layoutSlides: SlideData[]
    export let liveSlides: (LiveSlide | undefined)[]
    export let liveIndex: number
    export let nextIndex: number
    export let isLocked = false
    export let size = 2

    const dispatch = createEventDispatcher()

    $: columns = 4 - size

    $: endIndex = layoutSlides.findIndex((slide) => slide.end && !slide.disabled)

    function getName(id: string, index: number) {
        const slide = currentShow.slides[id]
        if (!slide?.group || slide.group === ".") return ""
        return removeTagsAndContent(getGroupName({ show: currentShow, showId }, id, slide.group, index) || "")
    }
</script>

<div class="grid" class:isLocked>
    {#each layoutSlides as layoutSlide, index}
        {@const slide = currentShow.slides?.[layoutSlide.id]}
        {@const isLive = index === liveIndex}
        {@const isNext = index === nextIndex && !isLive}
        {@const live = liveSlides[index]}

        {#if slide}
            <div class="thumbnail" class:isLive class:isNext class:disabled={layoutSlide.disabled} style="width: calc({100 / columns}% - {(8 * (columns - 1)) / columns}px);" data-live-index={index}>
                <Slide {showId} {slide} show={currentShow} {layoutSlides} {layoutSlide} {index} color={layoutSlide.color || null} output={live ? { ...live, color: "" } : null} active={isLive} endIndex={endIndex < 0 ? null : endIndex} columns={1} icons noQuickEdit centerPreview on:click={(event) => dispatch("play", { event, index })} />

                <button class="label" title={getName(layoutSlide.id, index)} tabindex="-1" on:click={(event) => dispatch("play", { event, index })}>
                    <span>{index + 1}</span>
                    {#if slide.notes}<Icon id="notes" size={0.7} white />{/if}
                    <span class="state">
                        {#if isLive}
                            <T id="present.on_screen" />
                            {#if live && live.maxLines > 1}{live.line + 1}/{live.maxLines}{/if}
                        {:else if isNext}
                            <T id="media.next" />
                        {/if}
                    </span>
                </button>
            </div>
        {/if}
    {/each}
</div>

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 8px;
        padding: 4px 10px 40px;
    }

    .thumbnail {
        --border: var(--primary-darkest);

        border: 3px solid var(--border);
        border-radius: 5px;
        background-color: var(--primary-darkest);
        overflow: hidden;
    }
    .thumbnail:hover {
        --border: var(--primary-lighter);
    }
    .thumbnail.isNext {
        --border: var(--secondary);
    }
    .thumbnail.isLive {
        --border: var(--live);
    }

    /* the slide has its own label and outline in the old slides view */
    .thumbnail :global(.main) {
        padding: 0;
        outline: none !important;
    }
    .thumbnail :global(.slide .label) {
        display: none;
    }
    .thumbnail :global(.slide) {
        cursor: pointer;
    }

    .label {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 4px 6px 3px;

        font: inherit;
        font-size: 0.8em;
        font-weight: bold;
        text-align: start;
        white-space: nowrap;

        color: var(--text);
        background-color: var(--primary-darkest);
        border: none;
        cursor: pointer;
    }
    .isLive .label {
        color: white;
        background-color: var(--live);
    }
    .disabled .label {
        opacity: 0.4;
    }

    .state {
        margin-inline-start: auto;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
