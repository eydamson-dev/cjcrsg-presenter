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
    .toolTabs {
        display: flex;
        margin-top: 7px;
        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }

    button {
        flex: 1;
        height: 29px;

        font: inherit;
        font-size: 0.88em;
        color: var(--text);
        background: none;
        border: none;
        border-bottom: 2px solid transparent;
        cursor: pointer;
    }
    button:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    button.active {
        background-color: var(--primary);
        border-bottom-color: var(--secondary);
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    @media screen and (max-height: 720px) {
        button {
            height: 25px;
        }
    }
</style>
