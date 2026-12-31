<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { TabsObj } from "../../../types/Tabs"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { setToolsHidden } from "./foldedTools"

    // "main/Tabs" also opens a tab when something is clicked in the slide, and takes the tabs that are meant for the right side
    export let tabs: TabsObj
    /** the selected tab, also while the tools are folded */
    export let active: string
    /** only the tabs are shown */
    export let folded = false

    const dispatch = createEventDispatcher<{ press: string; fold: boolean }>()

    function press(id: string) {
        setToolsHidden(false)
        dispatch("press", id)
    }

    function fold() {
        // a number that is being typed is stored when its field is left
        const focused = document.activeElement as HTMLElement | null
        if (!folded && focused?.closest(".editTools")) focused.blur()
        dispatch("fold", !folded)
    }

    $: words = folded ? "present.show_tools" : "present.hide_tools"
</script>

<div class="toolTabs" role="none" on:mousedown|preventDefault>
    <div class="tabList" role="tablist">
        {#each Object.entries(tabs) as [id, tab] (id)}
            <button type="button" role="tab" class="tab" class:active={active === id} aria-selected={active === id} disabled={!!tab.disabled} on:click={() => press(id)}>{translateText(tab.name, $dictionary)}</button>
        {/each}
    </div>

    <MaterialButton class="foldTools" style="padding: 0 12px;" title={words} on:click={fold}>
        <Icon id="options" />
        <span class="words">{translateText(words, $dictionary)}</span>
        <span class="arrow" class:up={!folded}><Icon id="expand" white /></span>
    </MaterialButton>
</div>

<style>
    /* small tabs like folders. The open one has the color of the tools under it, and joins them */
    .toolTabs {
        container-type: inline-size;
        display: flex;
        align-items: flex-end;
        gap: 8px;
        margin-top: 7px;
        padding: 6px 14px 0;
        background-color: var(--primary-darkest);
    }

    .tabList {
        flex: 1;
        min-width: 0;
        display: flex;
        gap: 4px;
    }

    .tab {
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
    .tab:hover:not(.active, :disabled) {
        background-color: var(--hover);
        opacity: 1;
    }
    .tab.active {
        font-weight: 600;
        background-color: var(--primary);
        border-color: var(--primary-lighter);
        box-shadow: inset 0 2px 0 var(--secondary);
        opacity: 1;
    }
    .tab:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .toolTabs > :global(.foldTools) {
        flex-shrink: 0;
        align-self: center;
        margin-inline-start: auto;
        height: 30px;
        font-size: 0.9em;
        gap: 8px;
    }
    .arrow {
        display: flex;
    }
    .arrow.up {
        transform: rotate(180deg);
    }

    @container (max-width: 480px) {
        .words {
            display: none;
        }
    }

    @media screen and (max-height: 720px) {
        .tab,
        .toolTabs > :global(.foldTools) {
            height: 27px;
        }
    }
</style>
