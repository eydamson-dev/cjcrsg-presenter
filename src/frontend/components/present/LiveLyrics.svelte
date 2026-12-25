<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Show, Slide, SlideData } from "../../../types/Show"
    import { groups } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { getGroupName, isSlideLocked } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { getSlideLines } from "./slideLines"
    import { getShortNames } from "./partNames"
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

    interface Row {
        index: number
        slide: Slide
        data: SlideData
        words: string
    }
    interface Part {
        name: string
        color: string
        rows: Row[]
    }

    $: parts = [$groups] && getParts(currentShow, layoutSlides)
    function getParts(show: Show, slides: SlideData[]) {
        const newParts: Part[] = []

        slides.forEach((data, index) => {
            const slide = show.slides?.[data.id]
            if (!slide) return

            if (slide.group !== null || !newParts.length) newParts.push(getPart(show, slide, data, index))
            newParts[newParts.length - 1].rows.push({ index, slide, data, words: getSlideLines(slide).join("\n") })
        })

        return newParts
    }

    function getPart(show: Show, slide: Slide, data: SlideData, index: number): Part {
        const group = slide.globalGroup ? $groups[slide.globalGroup] : null
        const groupName = group ? (group.default ? translateText(`groups.${group.name}`) : group.name) : slide.group
        const name = slide.globalGroup === "none" ? "" : getGroupName({ show, showId }, data.id, groupName, index, false, false) || ""

        return { name: name === "." || name === "—" ? "" : name, color: group?.color || slide.color || data.color || "", rows: [] }
    }

    $: shortNames = getShortNames(parts.map((part) => part.name))

    $: shiftRange = layoutSlides.map((_, index) => ({ index, showId }))

    const FONT_SIZES = [0.8, 0.92, 1.1, 1.35, 1.7]
</script>

<div class="lyrics" style="font-size: {FONT_SIZES[size - 1]}em;">
    {#each parts as part}
        <div class="part" style="--color: {part.color || 'var(--primary-lighter)'};">
            <div class="rows">
                {#each part.rows as { index, slide, data, words }, i}
                    {@const isLive = index === liveIndex}
                    {@const live = liveSlides[index]}

                    <div class="row context #{isLocked || isSlideLocked(showId, data.id, currentShow) ? 'default' : slide.group === null ? 'slideChild' : 'slide'}" class:isLive class:isNext={index === nextIndex && !isLive} class:disabled={data.disabled} data-live-index={index} role="none" on:click={(event) => dispatch("play", { event, index })}>
                        <SelectElem id="slide" data={{ index, showId }} draggable={!isLocked} {shiftRange} selectable={!isLocked} trigger="column">
                            <div class="content">
                                <div class="words">
                                    <span class:noWords={!words}>{words || translateText("present.no_words")}</span>
                                    {#if slide.notes}
                                        <span class="notes"><Icon id="notes" size={0.7} white />{slide.notes.replaceAll("\n", " ")}</span>
                                    {/if}
                                </div>

                                {#if isLive}
                                    <span class="state">
                                        <T id="present.on_screen" />
                                        {#if live && live.maxLines > 1}{live.line + 1}/{live.maxLines}{/if}
                                    </span>
                                {:else if index === nextIndex}
                                    <span class="state"><T id="media.next" /></span>
                                {/if}
                                {#if i === 0 && part.name}
                                    <span class="name" data-title={part.name}>{shortNames[part.name]}</span>
                                {/if}
                            </div>
                        </SelectElem>
                    </div>
                {/each}
            </div>
        </div>
    {/each}
</div>

<style>
    .lyrics {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 4px 10px 40px;
    }

    .part {
        display: flex;
        padding-inline-start: 6px;
        border-inline-start: 4px solid var(--color);
    }

    .name {
        flex-shrink: 0;
        padding: 1px 6px;

        font-size: max(0.7rem, 0.75em);
        font-weight: bold;
        border: 1px solid var(--color);
        border-radius: 4px;
        /* readable in both the dark and the light theme */
        color: color-mix(in srgb, var(--color) 60%, var(--text));
    }

    .rows {
        flex: 1;
        min-width: 0;

        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .row {
        position: relative;
        border-radius: 4px;
        background-color: var(--primary-darker);
        cursor: pointer;
    }
    .row:hover {
        background-color: var(--primary-darkest);
    }
    .row.isNext {
        box-shadow: inset 0 0 0 2px var(--secondary);
        background-color: var(--primary-darkest);
    }
    .row.isLive {
        color: white;
        background-color: var(--live);
    }
    .row.disabled {
        opacity: 0.35;
    }
    .row :global(.isSelected) {
        outline: 2px solid var(--text) !important;
        border-radius: 4px !important;
    }

    .content {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 10px;
        min-height: 2em;
    }

    .words {
        flex: 1;
        min-width: 0;

        line-height: 1.25;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    .isLive .words {
        font-weight: 600;
    }
    .isLive .name {
        color: white;
        border-color: white;
    }
    .noWords {
        opacity: 0.5;
        font-style: italic;
    }

    .notes {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.85em;
        opacity: 0.7;
    }

    .state {
        flex-shrink: 0;
        font-size: max(0.75rem, 0.8em);
        font-weight: bold;
    }
</style>
