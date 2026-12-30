<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Show, SlideData } from "../../../types/Show"
    import { activeDrawerTab, activeEdit, dictionary, drawer, os, resized, special } from "../../stores"
    import { startResizing, stopResizing } from "../../utils/cursor"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import Slide from "../slide/Slide.svelte"
    import { draggedHeight, type DragStart } from "./panelHeight"
    import SizeSlider from "./SizeSlider.svelte"
    import { clampSlideSize, getColumns, getSlideSize, SLIDE_SIZE } from "./slideSize"
    import { backgroundTabOpen, clearTicks, createTickGuard, getTickedIndexes, tickAll, tickedSlides, tickRange, toggleTick } from "./tickedSlides"

    export let showId: string
    export let show: Show
    export let layoutSlides: SlideData[]
    export let disabled = false
    export let add: () => void
    /** of the big slide above, which shares its room with this */
    export let editorHeight: () => number

    // HEIGHT

    let panelElem: HTMLElement
    let resizing: DragStart | null = null
    $: height = $resized.slidesPanel

    function startResize(e: MouseEvent) {
        if (e.button !== 0) return
        e.preventDefault()
        resizing = { y: e.clientY, panel: panelElem.offsetHeight, editor: editorHeight() }
        startResizing("ns-resize")
    }

    function resize(e: MouseEvent) {
        // the button can be let go where it is not heard
        if (!resizing || !e.buttons) return stopResize()
        // a press alone keeps the height as it was
        if (e.clientY === resizing.y && !height) return

        const slidesPanel = draggedHeight(resizing, e.clientY)
        resized.update((a) => ({ ...a, slidesPanel }))
    }

    function stopResize() {
        if (!resizing) return
        resizing = null
        stopResizing()
    }
    onDestroy(stopResize)

    function resetHeight() {
        resized.update((a) => {
            const { slidesPanel: _, ...others } = a
            return others
        })
    }

    // SIZE

    $: size = getSlideSize($special.slideStripSize)
    $: columns = getColumns(size)

    let width = 0
    $: isNarrow = width > 0 && width < 330

    function setSize(newSize: number) {
        newSize = clampSlideSize(newSize)
        if (newSize !== size) special.update((a) => ({ ...a, slideStripSize: newSize }))
    }

    let wheelTimeout: NodeJS.Timeout | null = null
    function wheel(e: WheelEvent) {
        if (!e.ctrlKey && !e.metaKey) return
        e.preventDefault()
        if (wheelTimeout) return

        setSize(size + (e.deltaY < 0 ? 1 : -1))
        wheelTimeout = setTimeout(() => (wheelTimeout = null), 120)
    }

    let listElem: HTMLElement | undefined
    $: if (listElem && layoutSlides.length && columns) showActive($activeEdit.slide ?? 0)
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

    // PICKING MORE SLIDES

    $: mediaOpen = $activeDrawerTab === "media" && $drawer.height > 40
    $: tickable = mediaOpen || $backgroundTabOpen
    $: canTick = tickable && !disabled && show.reference?.type !== "scripture"

    const guardTicks = createTickGuard()
    $: guardTicks(
        showId,
        show.settings?.activeLayout || "",
        layoutSlides.map((a) => a.id),
        tickable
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

<svelte:window on:dragstart={startDrag} on:dragend={endDrag} on:drop={endDrag} on:mousedown|capture={endDrag} on:mousemove={resize} on:mouseup={stopResize} />

<div class="picker" role="none" bind:this={panelElem} bind:clientWidth={width} on:wheel={wheel} style={height ? `flex: 0 1 ${height}px;max-height: none;` : ""}>
    <!-- "editTools" keeps the text and items selected -->
    <div class="resize editTools" role="none" on:mousedown={startResize} on:dblclick={resetHeight} />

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
        {#if !disabled}
            <button type="button" class="link headerAdd" on:click={add}>+ <T id="present.add_slide" /></button>
        {/if}
        {#if layoutSlides.length}
            <!-- "editTools" keeps the text and items selected -->
            <div class="headerSize editTools">
                <SizeSlider value={size} min={SLIDE_SIZE.min} max={SLIDE_SIZE.max} {isNarrow} on:change={(e) => setSize(e.detail)} />
            </div>
        {/if}
    </div>

    <div class="slides" bind:this={listElem} style="--columns: {columns};">
        {#each layoutSlides as layoutSlide, index}
            {@const slide = show.slides?.[layoutSlide.id]}
            {#if slide}
                {@const isTicked = showTicks && ticked.includes(index)}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <div class="slide" class:active={openIndex === index} class:ticked={isTicked} class:disabled={layoutSlide.disabled} data-edit-index={index} role="none" on:mousedown|capture={(e) => modifierClick(e, index)} on:click|capture={(e) => modifierClick(e, index)}>
                    <Slide {showId} {slide} {show} {layoutSlides} {layoutSlide} {index} color={layoutSlide.color || null} columns={1} noQuickEdit centerPreview stillBackground on:click={() => open(index)} />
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
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 90px;
        max-height: 42%;

        background-color: var(--primary);
        border-top: 3px solid var(--secondary);
    }

    /* over the line at the top, and a bit around it */
    .resize {
        position: absolute;
        z-index: 6;
        inset-inline: 0;
        top: -7px;
        height: 11px;
        cursor: ns-resize;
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

    /* the line keeps the height of its words */
    .headerSize {
        align-self: center;
        margin-block: -6px;
        margin-inline-end: -5px;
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

    /* above the Background tab of a presentation the slide is the large picture */
    .headerAdd {
        display: none;
    }
    :global(.tools:has(.backgroundContent) ~ .picker) {
        flex: 0 1 150px;
        max-height: 24%;
    }
    :global(.tools:has(.backgroundContent) ~ .picker .headerAdd) {
        display: block;
        flex-shrink: 0;
    }
    :global(.tools:has(.backgroundContent) ~ .picker .add) {
        display: none;
    }

    .slides {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;

        display: grid;
        /* a row is as high as its slides, not as high as the strip */
        align-content: start;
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

    /* about the shape of a slide, also when it is alone in its row */
    .add {
        aspect-ratio: 3 / 2;
        align-self: stretch;
        justify-self: stretch;
        min-width: 0;
        min-height: 44px;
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
