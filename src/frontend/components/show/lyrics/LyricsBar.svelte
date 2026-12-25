<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { formatNewShow, special, splitLines } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import { hasTemporaryName } from "./newLyrics"

    export let name: string
    export let isEmpty: boolean
    /** the most lines any slide has, 0 if there are no lyrics yet */
    export let linesPerSlide: number
    export let canSplit = true
    export let disabled = false

    const dispatch = createEventDispatcher()

    const LINES = [1, 2, 3, 4]

    // an empty song shows what the lyrics will be split into when they are added
    $: activeLines = isEmpty ? Number($splitLines) || 0 : linesPerSlide

    function selectLines(count: number) {
        // press again to keep the slides the way they are typed
        if (isEmpty && count === activeLines) {
            splitLines.set(0)
            return
        }

        splitLines.set(count)
        if (!isEmpty) dispatch("lines", count)
    }

    $: isTemporaryName = hasTemporaryName(name)

    let showMore = false
    $: if (!isEmpty) showMore = false
</script>

<div class="bar">
    <div class="name">
        <MaterialTextInput id="name" label="show.name" value={isTemporaryName ? "" : name} placeholder={isTemporaryName ? name : ""} {disabled} on:change={(e) => dispatch("rename", e.detail)} />
    </div>

    <div class="lines" role="group" aria-label={translateText("create_show.lines_per_slide")}>
        <span class="label"><T id="create_show.lines_per_slide" /></span>
        <div class="buttons">
            {#each LINES as count}
                <MaterialButton title="create_show.lines_per_slide_tip: <b>{count}</b>" style="min-width: 38px;padding: 6px;justify-content: center;" variant={activeLines === count ? "contained" : "outlined"} disabled={disabled || !canSplit} on:click={() => selectLines(count)}>{count}</MaterialButton>
            {/each}
        </div>
    </div>

    {#if isEmpty && !disabled}
        <MaterialButton icon="search" variant="outlined" title="create_show.search_web" disabled={isTemporaryName} on:click={() => dispatch("search")}>
            <T id="create_show.find_lyrics" />
        </MaterialButton>

        <MaterialButton icon="options" isActive={showMore} title={showMore ? "actions.close" : "create_show.more_options"} on:click={() => (showMore = !showMore)} />
    {/if}
</div>

{#if showMore}
    <div class="more">
        <MaterialToggleSwitch label="create_show.auto_groups" checked={$special.autoGroups !== false} defaultValue={true} on:change={(e) => special.set({ ...$special, autoGroups: e.detail })} />
        <MaterialToggleSwitch label="create_show.format_new_show" checked={$formatNewShow} defaultValue={false} on:change={(e) => formatNewShow.set(e.detail)} />
    </div>
{/if}

<style>
    .bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px 14px;

        padding: 10px 14px;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .name {
        flex: 1;
        min-width: 160px;
    }

    .lines {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .label {
        font-size: 0.75em;
        opacity: 0.8;
        white-space: nowrap;
    }

    .buttons {
        display: flex;
        gap: 4px;
    }

    .more {
        padding: 10px 14px;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
</style>
