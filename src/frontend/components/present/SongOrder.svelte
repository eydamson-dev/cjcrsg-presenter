<script lang="ts">
    import type { Show, Slide, SlideData } from "../../../types/Show"
    import { dictionary, groups } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { getGroupName } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { getSlideLines } from "./slideLines"
    import { setSongOrder } from "./songActions"

    export let showId: string
    export let show: Show
    export let disabled = false

    $: layoutSlides = (show.layouts?.[show.settings?.activeLayout]?.slides || []).filter((slide) => slide && show.slides[slide.id])

    // also the parts that are not sung right now
    $: parts = Object.keys(show.slides || {}).filter((id) => show.slides[id]?.group !== null)

    function getPart(id: string, index: number, _updater: any) {
        const slide: Slide = show.slides[id]
        const group = slide.globalGroup ? $groups[slide.globalGroup] : null
        const groupName = group ? (group.default ? translateText(`groups.${group.name}`, $dictionary) : group.name) : slide.group
        const name = getGroupName({ show, showId }, id, groupName, index, false, false) || ""
        const words = [slide, ...(slide.children || []).map((childId) => show.slides[childId])].flatMap(getSlideLines)[0] || ""

        return { name: name === "." ? "—" : name, color: group?.color || slide.color || "", words }
    }

    function setOrder(slides: SlideData[]) {
        if (!disabled) setSongOrder(showId, slides)
    }
    function move(index: number, to: number) {
        const slides = [...layoutSlides]
        slides.splice(to, 0, ...slides.splice(index, 1))
        setOrder(slides)
    }
    const remove = (index: number) => setOrder(layoutSlides.filter((_, i) => i !== index))
    const add = (id: string) => setOrder([...layoutSlides, { id }])
</script>

<div class="order">
    <ol>
        {#each layoutSlides as { id }, i}
            {@const part = getPart(id, i, show)}
            <li style="--color: {part.color || 'var(--secondary)'};">
                <span class="number">{i + 1}</span>
                <span class="name">{part.name}</span>
                <span class="words">{part.words}</span>

                <button type="button" title={translateText("present.move_up", $dictionary)} disabled={disabled || i === 0} on:click={() => move(i, i - 1)}><Icon id="up" size={1.2} white /></button>
                <button type="button" title={translateText("present.move_down", $dictionary)} disabled={disabled || i === layoutSlides.length - 1} on:click={() => move(i, i + 1)}><Icon id="down" size={1.2} white /></button>
                <button type="button" title={translateText("present.dont_sing", $dictionary)} disabled={disabled || layoutSlides.length < 2} on:click={() => remove(i)}><Icon id="close" size={1} white /></button>
            </li>
        {/each}
    </ol>

    <p><T id="present.sing_again" /></p>
    <div class="parts">
        {#each parts as id}
            {@const part = getPart(id, -1, show)}
            <button type="button" class="part" style="--color: {part.color || 'var(--secondary)'};" data-title={part.words} {disabled} on:click={() => add(id)}>+ {part.name}</button>
        {/each}
    </div>
</div>

<style>
    .order {
        flex: 1;
        min-height: 0;
        padding: 10px;
        overflow-y: auto;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
    }

    ol {
        display: flex;
        flex-direction: column;
        gap: 4px;
        list-style: none;
    }

    li {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 4px 6px 4px 10px;

        background-color: var(--primary-darker);
        border-inline-start: 4px solid var(--color);
        border-radius: 4px;
    }

    .number {
        width: 1.6em;
        font-size: 0.8em;
        opacity: 0.6;
    }
    .name,
    .part {
        font-weight: 600;
        color: color-mix(in srgb, var(--color) 60%, var(--text));
    }
    .name {
        width: 7em;
        flex-shrink: 0;
    }
    .words {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.9em;
        opacity: 0.8;
    }

    button {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 32px;
        height: 32px;

        font: inherit;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background-color: var(--focus);
    }
    button:disabled {
        opacity: 0.25;
        cursor: default;
    }

    p {
        margin: 14px 2px 6px;
        font-size: 0.85em;
        opacity: 0.8;
    }
    .parts {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .part {
        padding: 0 12px;
        font-size: 0.9em;
        border: 1px solid var(--color);
    }
</style>
