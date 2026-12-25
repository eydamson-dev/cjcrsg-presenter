<script lang="ts">
    import type { Show, SlideData } from "../../../types/Show"
    import { activeEdit } from "../../stores"
    import T from "../helpers/T.svelte"
    import Slide from "../slide/Slide.svelte"

    export let showId: string
    export let show: Show
    export let layoutSlides: SlideData[]
    export let disabled = false
    export let add: () => void

    const COLUMNS = 5

    let listElem: HTMLElement | undefined
    $: if (listElem && layoutSlides.length) showActive($activeEdit.slide ?? 0)
    function showActive(index: number) {
        // wait for a new slide to be drawn
        setTimeout(() => {
            const elem = listElem?.querySelector(`[data-edit-index="${index}"]`)
            if (!listElem || !elem) return

            const list = listElem.getBoundingClientRect()
            const { top, bottom } = elem.getBoundingClientRect()
            if (top < list.top) listElem.scrollTop -= list.top - top + 6
            else if (bottom > list.bottom) listElem.scrollTop += bottom - list.bottom + 6
        }, 60)
    }
</script>

<div class="picker">
    <p><b><T id="present.pick_slide" /></b> <span><T id="present.pick_slide_tip" /></span></p>

    <div class="slides" bind:this={listElem} style="--columns: {COLUMNS};">
        {#each layoutSlides as layoutSlide, index}
            {@const slide = show.slides?.[layoutSlide.id]}
            {#if slide}
                <div class="slide" class:active={$activeEdit.slide === index} class:disabled={layoutSlide.disabled} data-edit-index={index}>
                    <Slide {showId} {slide} {show} {layoutSlides} {layoutSlide} {index} color={layoutSlide.color || null} columns={1} noQuickEdit centerPreview on:click={() => activeEdit.set({ type: "show", slide: index, items: [], showId })} />
                </div>
            {/if}
        {/each}

        {#if !disabled}
            <button type="button" class="add" on:click={add}>+ <T id="present.add_slide" /></button>
        {/if}
    </div>
</div>

<style>
    .picker {
        display: flex;
        flex-direction: column;
        min-height: 90px;
        max-height: 42%;

        background-color: var(--primary);
        border-top: 1px solid var(--primary-lighter);
    }

    p {
        padding: 8px 14px 5px;
        font-size: 0.9em;
    }
    p span {
        margin-inline-start: 5px;
        opacity: 0.7;
    }

    .slides {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;

        display: grid;
        grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
        gap: 4px;
        padding: 0 11px 11px;
    }

    .slide {
        border-radius: 5px;
        border: 2px solid transparent;
    }
    .slide.active {
        border-color: var(--secondary);
        background-color: var(--focus);
    }

    .add {
        min-height: 60px;
        margin: 4px;

        font: inherit;
        font-size: 0.9em;
        color: var(--text);
        background: none;
        border: 2px dashed var(--primary-lighter);
        border-radius: 5px;
        cursor: pointer;
    }
    .add:hover {
        background-color: var(--hover);
        border-color: var(--secondary);
    }
</style>
