<script lang="ts">
    import { onDestroy } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { canAddToService } from "../service/openService"
    import { addVersesToService, clearSelection } from "./openBible"

    /** of the selected verses */
    export let name: string
    export let count: number

    // long enough to see it, and to not add it again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null
    async function add() {
        if (isAdded || !(await addVersesToService())) return
        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)
    }
    onDestroy(() => {
        if (addedTimeout) clearTimeout(addedTimeout)
    })
</script>

<div class="bar">
    <span class="reference" data-title={name}>{name}</span>
    {#if count > 1}
        <button class="clear" on:click={clearSelection}><T id="clear.general" /></button>
    {/if}

    <!-- a button that is off has no title -->
    <span class="add" data-title={translateText($canAddToService ? "context.addToProject [Ctrl+N]" : "bible.no_service", $dictionary)}>
        <MaterialButton variant="contained" style="padding: 6px 16px;min-height: 33px;" disabled={!count || !$canAddToService} on:click={add}>
            <Icon id={isAdded ? "check" : "add"} white />
            <T id="context.addToProject" />
        </MaterialButton>
    </span>
</div>

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        height: 51px;
        padding-inline: 14px;
        background-color: var(--primary);
    }
    .reference {
        font-size: 0.95em;
        font-weight: bold;
        opacity: 0.8;

        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .clear {
        flex-shrink: 0;
        padding: 6px 2px;

        font: inherit;
        font-size: 0.9em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .clear:hover {
        text-decoration: underline;
    }
    .add {
        flex-shrink: 0;
        margin-inline-start: auto;
    }
</style>
