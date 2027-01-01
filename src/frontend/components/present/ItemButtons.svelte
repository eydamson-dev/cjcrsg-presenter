<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item } from "../../../types/Show"
    import { dictionary, timers } from "../../stores"
    import { translateText } from "../../utils/language"
    import { createDragReorder, reorderArray } from "../helpers/dragReorder"
    import { getItemName } from "./selectedItems"

    // the names of the items on a slide, from the back to the front

    /** Each item with its place on the slide. They come together: in a slot, two values can be of different slides for a moment */
    export let buttons: { item: Item; index: number }[]
    /** the ones that are lit */
    export let active: number[] = []
    /** drag one to change the order, or right-click it */
    export let canArrange = false
    /** its entries copy and delete on other slides, which a template and overlay do not have */
    export let hasSlideMenu = true
    export let disabled = false

    const dispatch = createEventDispatcher<{ pick: { index: number; add: boolean }; order: number[] }>()

    // the buttons stay where they are while dragging, as they are not equally wide. A line shows where it goes
    $: indexes = buttons.map(({ index }) => index)
    const drag = createDragReorder((from, to) => dispatch("order", reorderArray(indexes, from, to)))
    const { draggedIndices, dragOverIndex } = drag
    $: isAfter = ($dragOverIndex ?? 0) > Math.max(...$draggedIndices)
    $: canDrag = canArrange && !disabled && buttons.length > 1

    function getTitle(item: Item, _updater: any) {
        const { words, file } = getItemName(item)
        return words || file || (item.type === "timer" ? $timers[item.timer?.id || item.timerId || ""]?.name : "") || ""
    }

    function startDrag(e: DragEvent, i: number) {
        if (!canDrag) return
        e.stopPropagation()
        if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move"
            e.dataTransfer.setData("text/plain", String(i))
        }
        drag.onDragStart(i, active)
    }
    function dragOver(e: DragEvent, i: number) {
        if (!$draggedIndices.length) return
        e.preventDefault()
        e.stopPropagation()
        drag.onDragOver(i)
    }
    function drop(e: DragEvent, i: number) {
        if (!$draggedIndices.length) return
        e.preventDefault()
        e.stopPropagation()
        drag.onDrop(i)
    }
</script>

<div class="itemButtons" role="group">
    {#each buttons as { item, index }, i (index)}
        {@const { key, words } = getItemName(item)}
        {@const isTarget = $dragOverIndex === i && !$draggedIndices.includes(i)}
        <div class="spot" class:dragged={$draggedIndices.includes(i)} class:before={isTarget && !isAfter} class:after={isTarget && isAfter} role="none" draggable={canDrag} on:dragstart={(e) => startDrag(e, i)} on:dragover={(e) => dragOver(e, i)} on:drop={(e) => drop(e, i)} on:dragend={() => canDrag && drag.onDragEnd()}>
            <!-- the menu reads the index from the id -->
            <button type="button" id={canArrange ? `#${index}` : undefined} class="itemButton {canArrange && hasSlideMenu ? 'context #arrange_item' : ''}" class:active={active.includes(index)} aria-pressed={active.includes(index)} data-title={getTitle(item, $timers)} {disabled} on:click={(e) => dispatch("pick", { index, add: e.ctrlKey || e.metaKey || e.shiftKey })}>
                {words || translateText(key, $dictionary)}
            </button>
        </div>
    {/each}
</div>

<style>
    .itemButtons {
        display: flex;
        flex-wrap: wrap;
        max-width: 100%;
        overflow: hidden;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }

    .spot {
        position: relative;
        display: flex;
        min-width: 0;
        max-width: 180px;
        border-inline-end: 1px solid var(--primary-lighter);
    }
    .spot:last-child {
        border-inline-end: none;
    }
    .spot.dragged {
        opacity: 0.35;
    }
    .spot.before::before,
    .spot.after::after {
        content: "";
        position: absolute;
        inset-block: 0;
        z-index: 1;
        width: 3px;
        background-color: var(--secondary);
    }
    .spot.before::before {
        inset-inline-start: 0;
    }
    .spot.after::after {
        inset-inline-end: 0;
    }

    .itemButton {
        min-width: 0;
        height: 30px;
        padding: 0 11px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }
    .itemButton:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    .itemButton.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    .itemButton:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
