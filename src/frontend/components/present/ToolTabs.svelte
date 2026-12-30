<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { TabsObj } from "../../../types/Tabs"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"

    // "main/Tabs" also opens a tab when something is clicked in the slide, and takes the tabs that are meant for the right side
    export let tabs: TabsObj
    /** empty when the tools are folded */
    export let active: string

    const dispatch = createEventDispatcher<{ press: string }>()
</script>

<div class="toolTabs" role="tablist" tabindex="-1" on:mousedown|preventDefault>
    {#each Object.entries(tabs) as [id, tab] (id)}
        <button type="button" role="tab" class:active={active === id} aria-selected={active === id} disabled={!!tab.disabled} on:click={() => dispatch("press", id)}>{translateText(tab.name, $dictionary)}</button>
    {/each}
</div>

<style>
    /* small tabs like folders. The open one has the color of the tools under it, and joins them */
    .toolTabs {
        display: flex;
        gap: 4px;
        margin-top: 7px;
        padding: 6px 14px 0;
        background-color: var(--primary-darkest);
    }

    button {
        /* they share the width when there is not enough of it */
        flex: 0 1 120px;
        min-width: 0;
        height: 32px;
        padding: 0 8px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;

        font: inherit;
        font-size: 0.88em;
        color: var(--text);
        background: none;
        border: 1px solid transparent;
        border-bottom: none;
        border-radius: 7px 7px 0 0;
        opacity: 0.75;
        cursor: pointer;
    }
    button:hover:not(.active, :disabled) {
        background-color: var(--hover);
        opacity: 1;
    }
    button.active {
        font-weight: 600;
        background-color: var(--primary);
        border-color: var(--primary-lighter);
        box-shadow: inset 0 2px 0 var(--secondary);
        opacity: 1;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    @media screen and (max-height: 720px) {
        button {
            height: 27px;
        }
    }
</style>
