<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { drawer } from "../../stores"
    import T from "../helpers/T.svelte"
    import { LOOKS } from "./backgroundStyle"

    /** the small picture of the background. Empty for an input or a website */
    export let picture = ""
    export let active = "normal"
    export let disabled = false
    /** two rows with the name on the picture, to stand at the side of other tools */
    export let small = false

    // small pictures when there is little height, so the large one above stays large
    let innerHeight = 0
    $: low = $drawer.height > 40 || innerHeight < 1000

    const dispatch = createEventDispatcher<{ select: string; failed: void }>()
</script>

<svelte:window bind:innerHeight />

<div class="looks" class:small class:low={low && !small}>
    <span class="label"><T id={small ? "edit.filters" : "present.look"} /></span>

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
        container-type: inline-size;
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
        display: grid;
        grid-template-columns: repeat(11, minmax(0, 1fr));
        gap: 4px;
    }
    @container (max-width: 640px) {
        .row {
            grid-template-columns: repeat(6, minmax(0, 1fr));
        }
    }
    .low {
        padding-block: 5px 7px;
    }
    .low .label {
        display: none;
    }
    .low .view {
        aspect-ratio: auto;
        height: 30px;
    }

    button {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
        padding: 0 0 5px;
        overflow: hidden;

        font: inherit;
        font-size: 0.75em;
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

    /* the small form */
    .looks.small {
        /* the width of the tools around it decides, not its own */
        container-type: normal;
        box-sizing: content-box;
        align-self: flex-start;
        width: 345px;
        margin: 9px 14px 12px 0;
        padding: 0 0 0 16px;
        border-inline-start: 1px solid var(--primary-lighter);
    }
    .small .label {
        margin-bottom: 3px;
        font-size: 0.72em;
        opacity: 0.8;
    }
    .small .row {
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 5px;
    }
    .small button {
        position: relative;
        height: 42px;
        padding: 0;
        border: none;
        border-radius: 5px;
    }
    .small button.active {
        box-shadow: 0 0 0 2px var(--secondary);
    }
    .small .view {
        position: absolute;
        inset: 0;
        height: 100%;
        aspect-ratio: auto;
        opacity: 0.92;
    }
    .small button.active .view,
    .small button:hover:not(:disabled) .view {
        opacity: 1;
    }
    .small .name {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 0 2px 3px;

        font-size: 10.5px;
        font-weight: 600;
        line-height: 1.05;
        /* on the picture, in every theme */
        color: white;
        text-shadow: 0 1px 2px black;
        background: linear-gradient(transparent 30%, rgb(0 0 0 / 0.8));
    }

    /* one row under the other tools */
    @container (max-width: 1080px) {
        .looks.small {
            align-self: stretch;
            width: auto;
            margin: 6px 14px 8px;
            padding: 0;
            border: none;
        }
        .small .row {
            display: flex;
            overflow-x: auto;
            /* room for the line around the picked one */
            padding: 2px;
        }
        .small button {
            flex: 0 0 53px;
        }
    }
</style>
