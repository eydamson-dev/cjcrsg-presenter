<script lang="ts">
    import { special } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import SizeSlider from "../../present/SizeSlider.svelte"

    export let notes = ""
    /** which slide they are of */
    export let slide: string

    const SIZES = [1, 1.15, 1.35, 1.6, 1.9]
    const DEFAULT = 3
    $: size = Math.max(1, Math.min(SIZES.length, Number($special.powerPointNotesSize) || DEFAULT))

    let width = 0
    $: isNarrow = width > 0 && width < 330

    function setSize(newSize: number) {
        newSize = Math.max(1, Math.min(SIZES.length, newSize))
        if (newSize !== size) special.update((a) => ({ ...a, powerPointNotesSize: newSize }))
    }

    let scrollTimeout: NodeJS.Timeout | null = null
    function wheel(e: WheelEvent) {
        if (!e.ctrlKey && !e.metaKey) return
        e.preventDefault()
        if (scrollTimeout) return

        setSize(size + (e.deltaY < 0 ? 1 : -1))
        scrollTimeout = setTimeout(() => (scrollTimeout = null), 120)
    }

    // a new slide is read from the top
    let textElem: HTMLElement | undefined
    $: scrollToTop(slide)
    function scrollToTop(_slide: string) {
        if (textElem) textElem.scrollTop = 0
    }
</script>

<div class="notes" role="none" bind:clientWidth={width} on:wheel={wheel}>
    <div class="header">
        <span class="title"><T id="tools.notes" /></span>
        <SizeSlider value={size} min={1} max={SIZES.length} {isNarrow} on:change={(e) => setSize(e.detail)} />
    </div>

    <!-- only as text, never as HTML -->
    <div class="text" style="font-size: {SIZES[size - 1]}em;" bind:this={textElem}>
        {#if notes.trim()}{notes}{:else}<span class="empty"><T id="presentation_control.no_notes" /></span>{/if}
    </div>
</div>

<style>
    .notes {
        flex: 1;
        min-height: 130px;

        display: flex;
        flex-direction: column;

        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        overflow: hidden;
    }

    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;

        padding: 4px 8px 4px 12px;
        background-color: var(--primary-darkest);
    }
    .title {
        font-weight: bold;
    }

    .text {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
        padding: 14px 16px;

        line-height: 1.4;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        user-select: text;
    }
    .empty {
        opacity: 0.5;
    }
</style>
