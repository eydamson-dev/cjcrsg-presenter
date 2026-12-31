<script lang="ts">
    import { activeProject, activeShow, outLocked, outputs, projects, special } from "../../../stores"
    import { encodeFilePath } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import SizeSlider from "../../present/SizeSlider.svelte"
    import { powerPointSlides, startPowerPoint } from "./playPowerPoint"
    import { getLivePowerPoint, getPowerPointName } from "./viewPowerPoint"

    $: path = $activeShow?.id || ""
    $: slides = $powerPointSlides[path]?.slides || []
    $: liveIndex = getLivePowerPoint($outputs, path)?.page ?? -1

    // SIZE, the same one as for the slides of a presentation

    const MIN = 1
    const MAX = 3
    $: size = Math.max(MIN, Math.min(MAX, Number($special.liveSlideSize) || 2))
    $: columns = 4 - size

    let width = 0
    $: isNarrow = width > 0 && width < 330

    function setSize(newSize: number) {
        newSize = Math.max(MIN, Math.min(MAX, newSize))
        if (newSize !== size) special.update((a) => ({ ...a, liveSlideSize: newSize }))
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
    function play(index: number) {
        if ($outLocked || !$activeShow) return

        isClicked = true
        setTimeout(() => (isClicked = false), 500)
        startPowerPoint({ id: path, name: getPowerPointName($activeShow, $projects[$activeProject || ""]?.shows) }, index + 1)
    }

    let listElem: HTMLElement | undefined
    $: scrollToTop(path)
    function scrollToTop(_path: string) {
        if (listElem) listElem.scrollTop = 0
    }

    $: if (liveIndex > -1 && slides.length) scrollToLive(liveIndex)
    function scrollToLive(index: number) {
        if (isClicked) return
        setTimeout(() => {
            const elem = listElem?.querySelector<HTMLElement>(`[data-live-index="${index}"]`)
            if (!listElem || !elem) return

            // keep some of the next slides visible
            const list = listElem.getBoundingClientRect()
            const { top, bottom, height } = elem.getBoundingClientRect()
            if (top >= list.top && bottom + height * 1.5 <= list.bottom) return
            listElem.scrollTo({ top: listElem.scrollTop + top - list.top - list.height / 4, behavior: "smooth" })
        }, 50)
    }
</script>

<div class="panel" role="none" bind:clientWidth={width} on:wheel={wheel}>
    {#if slides.length}
        <div class="header">
            <span class="title"><T id="present.click_slide" /></span>
            <SizeSlider value={size} min={MIN} max={MAX} {isNarrow} on:change={(e) => setSize(e.detail)} />
        </div>
    {/if}

    <div class="list" bind:this={listElem}>
        <div class="grid">
            {#each slides as slide, index}
                <button class="thumbnail" class:isLive={index === liveIndex} class:isHidden={slide.hidden} class:isLocked={$outLocked} style="width: calc({100 / columns}% - {(8 * (columns - 1)) / columns}px);" tabindex="-1" data-title={slide.title} data-live-index={index} on:click={() => play(index)}>
                    <span class="picture">
                        <img src={encodeFilePath(slide.picture)} alt="" loading="lazy" draggable="false" />
                    </span>
                    <span class="label">{index + 1}</span>
                </button>
            {/each}
        </div>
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

    .list {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
    }

    /* looks like the slides of a presentation (LiveThumbnails) */
    .grid {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 8px;
        padding: 4px 10px 40px;
    }

    .thumbnail {
        --border: var(--primary-darkest);

        display: flex;
        flex-direction: column;
        padding: 0;

        font: inherit;
        color: var(--text);
        border: 3px solid var(--border);
        border-radius: 5px;
        background-color: var(--primary-darkest);
        overflow: hidden;
        cursor: pointer;
    }
    .thumbnail:hover {
        --border: var(--primary-lighter);
    }
    .thumbnail.isLive {
        --border: var(--live);
    }
    .thumbnail.isLocked {
        cursor: default;
    }

    .picture {
        display: block;
        width: 100%;
        aspect-ratio: 16 / 9;
        background-color: black;
    }
    .picture img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .label {
        width: 100%;
        padding: 4px 6px 3px;

        font-size: 0.8em;
        font-weight: bold;
        text-align: start;
    }
    .isLive .label {
        color: white;
        background-color: var(--live);
    }
    .isHidden .picture,
    .isHidden .label {
        opacity: 0.4;
    }
</style>
