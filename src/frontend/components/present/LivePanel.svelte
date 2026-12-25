<script lang="ts">
    import { activeEdit, activeShow, cachedShowsData, outputs, outputSlideCache, showsCache, special } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { getActiveOutputs } from "../helpers/output"
    import { OutputHelper } from "../helpers/OutputHelper"
    import { getCachedShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import DropArea from "../system/DropArea.svelte"
    import LiveLyrics from "./LiveLyrics.svelte"
    import { getLiveSlides } from "./liveSlides"
    import LiveThumbnails from "./LiveThumbnails.svelte"
    import { playSlide } from "./playSlide"
    import { presentScreen } from "./presentScreen"

    $: showId = $activeShow?.id || ""
    $: currentShow = $showsCache[showId]
    $: layoutId = currentShow?.settings?.activeLayout || ""
    $: layoutSlides = currentShow ? getCachedShow(showId, layoutId, $cachedShowsData)?.layout || [] : []

    $: isSong = $presentScreen === "song"

    $: outputIds = getActiveOutputs($outputs, false, true)
    $: liveSlides = getLiveSlides(outputIds, { outputs: $outputs, cleared: $outputSlideCache }, { showId, layoutId })
    $: liveIndex = liveSlides.findIndex((a) => a && !a.cached)

    $: nextIndex = [layoutSlides, $outputSlideCache] && getNextIndex(getActiveOutputs($outputs, true, true, true)[0], showId, layoutId)
    function getNextIndex(outputId: string, currentShowId: string, currentLayoutId: string) {
        const upcoming = OutputHelper.getUpcoming(outputId)
        return upcoming?.id === currentShowId && upcoming.layout === currentLayoutId ? (upcoming.index ?? -1) : -1
    }

    // SIZE

    const SIZES = {
        song: { key: "liveTextSize", min: 1, max: 5, default: 2 },
        slides: { key: "liveSlideSize", min: 1, max: 3, default: 2 }
    }
    $: sizes = isSong ? SIZES.song : SIZES.slides
    $: size = Math.max(sizes.min, Math.min(sizes.max, Number($special[sizes.key]) || sizes.default))

    function setSize(newSize: number) {
        newSize = Math.max(sizes.min, Math.min(sizes.max, newSize))
        if (newSize !== size) special.update((a) => ({ ...a, [sizes.key]: newSize }))
    }

    let scrollTimeout: NodeJS.Timeout | null = null
    function wheel(e: WheelEvent) {
        if (!e.ctrlKey && !e.metaKey) return
        e.preventDefault()
        if (scrollTimeout) return

        setSize(size + (e.deltaY < 0 ? 1 : -1))
        scrollTimeout = setTimeout(() => (scrollTimeout = null), 120)
    }

    // PLAY

    // don't move the list away from the mouse after clicking in it
    let isClicked = false
    function play(e: CustomEvent<{ event: MouseEvent; index: number }>) {
        isClicked = playSlide(e.detail.event, showId, layoutId, e.detail.index)
        if (isClicked) setTimeout(() => (isClicked = false), 500)
    }

    // the arrow keys move the selected items in the slide editor, but here they should show the next slide
    function stopEditing() {
        if ($activeEdit.items.length) activeEdit.update((a) => ({ ...a, items: [] }))
    }

    let listElem: HTMLElement | undefined
    $: if (liveIndex > -1) scrollToLive(liveIndex)
    function scrollToLive(index: number) {
        if (isClicked) return
        setTimeout(() => {
            if (!listElem) return
            const elem = listElem.querySelector<HTMLElement>(`[data-live-index="${index}"]`)
            if (!elem) return

            // keep some of the next slides visible
            const list = listElem.getBoundingClientRect()
            const { top, bottom, height } = elem.getBoundingClientRect()
            if (top >= list.top && bottom + height * 1.5 <= list.bottom) return
            listElem.scrollTo({ top: listElem.scrollTop + top - list.top - list.height / 4, behavior: "smooth" })
        }, 50)
    }

    const profile = getAccess("shows")
    $: isLocked = currentShow?.locked || profile.global === "read" || profile[currentShow?.category || ""] === "read"

    $: slidesData = { showId, currentShow, layoutSlides, liveSlides, liveIndex, nextIndex, isLocked, size }
</script>

<div class="panel" role="none" on:wheel={wheel} on:mousedown={stopEditing}>
    <div class="header">
        <span class="title"><T id={isSong ? "present.click_words" : "present.click_slide"} /></span>

        {#if layoutSlides.length}
            <div class="size">
                <button disabled={size <= sizes.min} aria-label="-" on:click={() => setSize(size - 1)}>−</button>
                <input type="range" min={sizes.min} max={sizes.max} step="1" value={size} aria-label="size" on:input={(e) => setSize(Number(e.currentTarget.value))} on:change={(e) => e.currentTarget.blur()} />
                <button disabled={size >= sizes.max} aria-label="+" on:click={() => setSize(size + 1)}>+</button>
            </div>
        {/if}
    </div>

    <div class="list {isLocked ? '' : 'context #shows__close'}" bind:this={listElem}>
        <DropArea id="all_slides" selectChildren>
            <DropArea id="slides" hoverTimeout={0} selectChildren>
                {#if !layoutSlides.length}
                    <p class="empty"><T id={isSong ? "present.empty_song" : "empty.slides"} /></p>
                {:else if isSong}
                    <LiveLyrics {...slidesData} on:play={play} />
                {:else}
                    <LiveThumbnails {...slidesData} on:play={play} />
                {/if}
            </DropArea>
        </DropArea>
    </div>
</div>

<style>
    .panel {
        --live: #d92f3f;

        flex: 1;
        min-height: 0;

        display: flex;
        flex-direction: column;

        border-top: 1px solid var(--primary-lighter);
    }

    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;

        padding: 8px 10px 4px 12px;
    }

    .title {
        font-size: 0.95em;
        font-weight: 600;
    }

    .size {
        display: flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
    }
    .size button {
        width: 26px;
        height: 26px;

        font-size: 1.2em;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    .size button:hover {
        background-color: var(--hover);
    }
    .size button:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .size input {
        width: 80px;
        accent-color: var(--secondary);
        cursor: pointer;
    }

    .list {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
    }
    .list :global(.droparea) {
        height: auto;
        min-height: 100%;
        overflow: visible;
    }

    .empty {
        padding: 20px 14px;
        white-space: normal;
        text-align: center;
        opacity: 0.6;
    }
</style>
