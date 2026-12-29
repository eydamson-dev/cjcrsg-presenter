<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Show, SlideData } from "../../../types/Show"
    import { activeDrawerTab, activeEdit, dictionary, drawer, os } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Slide from "../slide/Slide.svelte"
    import { clearTicks, createTickGuard, getTickedIndexes, tickAll, tickedSlides, tickRange, toggleTick } from "./tickedSlides"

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

    // TICK BOXES

    $: mediaOpen = $activeDrawerTab === "media" && $drawer.height > 40
    $: canTick = mediaOpen && !disabled && show.reference?.type !== "scripture"

    const guardTicks = createTickGuard()
    $: guardTicks(
        showId,
        show.settings?.activeLayout || "",
        layoutSlides.map((a) => a.id),
        mediaOpen
    )
    onDestroy(clearTicks)

    let dragging = false
    function startDrag(e: DragEvent) {
        if (!e.defaultPrevented) dragging = true
    }
    // a drag has no mouse presses, so one means that the end of a drag was missed
    function endDrag() {
        dragging = false
    }

    $: showTicks = canTick && !dragging
    $: openIndex = $activeEdit.slide ?? 0
    $: ticked = getTickedIndexes(showId, $tickedSlides, openIndex, layoutSlides.length)
    $: allTicked = ticked.length === layoutSlides.length
    $: countText = $dictionary && (ticked.length === 1 ? translateText("present.slide_selected") : translateText("present.slides_selected").replace("$1", ticked.length.toString()))

    function open(index: number) {
        clearTicks()
        activeEdit.set({ type: "show", slide: index, items: [], showId })
    }

    // caught before the slide gets it, which would open it and take the selection away from the Media tab
    function modifierClick(e: MouseEvent, index: number) {
        // Ctrl+click on a Mac is a right-click
        const toggle = $os.platform === "darwin" ? e.metaKey : e.ctrlKey || e.metaKey
        if (!showTicks || e.button !== 0 || (!toggle && !e.shiftKey)) return

        e.preventDefault()
        e.stopPropagation()
        if (e.type !== "click") return

        if (e.shiftKey) tickRange(showId, index, openIndex)
        else toggleTick(showId, index, openIndex)
    }
</script>

<svelte:window on:dragstart={startDrag} on:dragend={endDrag} on:drop={endDrag} on:mousedown|capture={endDrag} />

<div class="picker">
    <div class="header">
        {#if showTicks && layoutSlides.length}
            <p><b>{countText}</b> <span><T id="present.tick_tip" /></span></p>
            {#if layoutSlides.length > 1}
                <!-- "editTools" keeps the selection in the Media tab -->
                <button type="button" class="link editTools" on:mousedown|preventDefault on:click={() => (allTicked ? clearTicks() : tickAll(showId, layoutSlides.length))}>
                    <T id={allTicked ? "present.select_none" : "present.select_all"} />
                </button>
            {/if}
        {:else}
            <p><b><T id="present.pick_slide" /></b> <span><T id="present.pick_slide_tip" /></span></p>
        {/if}
    </div>

    <div class="slides" bind:this={listElem} style="--columns: {COLUMNS};">
        {#each layoutSlides as layoutSlide, index}
            {@const slide = show.slides?.[layoutSlide.id]}
            {#if slide}
                {@const isTicked = showTicks && ticked.includes(index)}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <div class="slide" class:active={openIndex === index} class:ticked={isTicked} class:disabled={layoutSlide.disabled} data-edit-index={index} role="none" on:mousedown|capture={(e) => modifierClick(e, index)} on:click|capture={(e) => modifierClick(e, index)}>
                    <Slide {showId} {slide} {show} {layoutSlides} {layoutSlide} {index} color={layoutSlide.color || null} columns={1} noQuickEdit centerPreview stillBackground on:click={() => open(index)} />
                    {#if showTicks}
                        <button type="button" class="tick editTools" class:checked={isTicked} role="checkbox" aria-checked={isTicked} aria-label="{translateText('present.tick_slide', $dictionary)} {index + 1}" on:mousedown|preventDefault on:click={() => toggleTick(showId, index, openIndex)}>
                            {#if isTicked}<Icon id="check" size={1.1} white />{/if}
                        </button>
                    {/if}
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

    .header {
        display: flex;
        align-items: baseline;
        gap: 12px;
        padding: 8px 14px 5px;
        font-size: 0.9em;
    }
    .header p {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .header p span {
        margin-inline-start: 5px;
        opacity: 0.7;
    }

    .link {
        font: inherit;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .link:hover {
        text-decoration: underline;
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
        position: relative;
        border-radius: 5px;
        border: 2px solid transparent;
    }
    .slide.ticked {
        border-color: var(--secondary);
    }
    .slide.active {
        border-color: var(--secondary);
        background-color: var(--focus);
    }

    /* dark with a white edge, so it's seen on white and on black slides */
    .tick {
        position: absolute;
        top: 7px;
        inset-inline-end: 7px;
        z-index: 5;

        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;

        background-color: rgb(0 0 0 / 0.55);
        border: 2px solid white;
        border-radius: 6px;
        box-shadow: 0 0 0 1px rgb(0 0 0 / 0.7);
        cursor: pointer;
    }
    .tick.checked {
        color: var(--secondary-text);
        background-color: var(--secondary);
        border-color: var(--secondary);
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
