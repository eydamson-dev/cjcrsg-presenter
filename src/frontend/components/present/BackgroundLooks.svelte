<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import T from "../helpers/T.svelte"
    import { LOOKS } from "./backgroundStyle"

    /** the small picture of the background. Empty for an input or a website */
    export let picture = ""
    export let active = "normal"
    export let disabled = false

    const dispatch = createEventDispatcher<{ select: string; failed: void }>()
</script>

<div class="looks">
    <span class="label"><T id="present.look" /></span>

    <div class="row">
        {#each LOOKS as { name, filter }}
            <button type="button" class:active={active === name} aria-pressed={active === name} {disabled} on:click={() => dispatch("select", name)}>
                <span class="view">
                    {#if picture}
                        <img src={picture} style="filter: {filter || 'none'};" alt="" draggable="false" on:error={() => dispatch("failed")} />
                    {:else}
                        <span class="sample" style="filter: {filter || 'none'};" />
                    {/if}
                </span>
                <span class="name"><T id="present.look_{name}" /></span>
            </button>
        {/each}
    </div>
</div>

<style>
    .looks {
        flex-shrink: 0;
        min-width: 0;
        padding: 9px 14px 12px;
    }

    .label {
        display: block;
        margin-bottom: 7px;
        font-size: 0.85em;
    }

    .row {
        display: flex;
        gap: 8px;
        overflow-x: auto;
    }

    button {
        flex: 1 0 82px;
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
        padding: 0 0 5px;
        overflow: hidden;

        font: inherit;
        font-size: 0.82em;
        text-align: center;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 2px solid transparent;
        border-radius: 6px;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background-color: var(--hover);
    }
    button.active {
        font-weight: 600;
        border-color: var(--secondary);
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .view {
        display: block;
        width: 100%;
        aspect-ratio: 16/9;
        overflow: hidden;
    }
    img,
    .sample {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .sample {
        background: linear-gradient(160deg, #6a5acd, #d98a5f 50%, #2f6b3a);
    }

    .name {
        white-space: normal;
        line-height: 1.2;
    }
</style>
