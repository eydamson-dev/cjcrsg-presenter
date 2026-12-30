<script lang="ts">
    import { tick } from "svelte"
    import { selected } from "../../stores"
    import { type BibleVerse, selectVerses } from "./openBible"

    export let verses: BibleVerse[]
    /** the numbers of the selected verses */
    export let selectedNumbers: Set<number>
    export let copyright = ""

    // a selected verse changes on the click, because the press can also be the start of a drag
    let isPressed = false

    function mousedown(e: MouseEvent, verse: BibleVerse) {
        if (e.button === 1) return

        // for the drag, the right-click menu and Ctrl + A
        selected.set({ id: "scripture", data: [] })

        isPressed = selectedNumbers.has(verse.number)
        if (!isPressed) selectVerses(verse.id, e)
    }

    function click(e: MouseEvent, verse: BibleVerse) {
        if (isPressed) selectVerses(verse.id, e)
        isPressed = false
    }

    let listElem: HTMLElement | undefined
    $: if (listElem) scrollToSelected(verses)
    async function scrollToSelected(_verses: BibleVerse[]) {
        await tick()
        // not "listElem.scrollTop =": that counts as a change of listElem, and would run this again forever
        const list = listElem
        if (!list) return
        const elem = list.querySelector<HTMLElement>(".isSelected")
        list.scrollTop = elem ? elem.offsetTop - list.clientHeight / 4 : 0
    }
</script>

<div class="verses context #scripture_verse" bind:this={listElem}>
    {#each verses as verse}
        <div class="verse" class:isSelected={selectedNumbers.has(verse.number)} draggable="true" role="none" on:mousedown={(e) => mousedown(e, verse)} on:click={(e) => click(e, verse)}>
            <span class="number">{verse.id}</span>
            <span class="text" dir="auto">{@html verse.html}</span>
        </div>
    {/each}

    {#if copyright}
        <p class="copyright">{copyright}</p>
    {/if}
</div>

<style>
    .verses {
        position: relative;
        height: 100%;
        padding: 6px 6px 20px;
        overflow: hidden auto;
    }

    .verse {
        display: flex;
        gap: 13px;

        margin-bottom: 1px;
        padding: 8px 10px 8px 0;
        border-radius: 4px;

        font-size: 0.95em;
        line-height: 1.45;
        cursor: pointer;
        user-select: none;
    }
    .verse:hover {
        background-color: var(--hover);
    }
    .verse.isSelected {
        background-color: color-mix(in srgb, var(--secondary) 20%, transparent);
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }

    .number {
        flex-shrink: 0;
        min-width: 32px;
        padding-inline-start: 6px;

        color: var(--secondary);
        font-weight: bold;
        text-align: end;
        white-space: nowrap;
    }
    .text {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .text :global(.wj) {
        color: #ff5050;
    }
    .text :global(.xt) {
        display: none;
    }
    .text :global(.uncertain) {
        opacity: 0.7;
        font-size: 0.8em;
        font-style: italic;
    }
    .text :global(.undertitle) {
        display: block;
        color: var(--secondary);
        font-weight: 600;
    }

    .copyright {
        padding: 24px 45px 0;
        font-size: 0.8em;
        font-style: italic;
        text-align: center;
        white-space: normal;
        opacity: 0.5;
    }
</style>
