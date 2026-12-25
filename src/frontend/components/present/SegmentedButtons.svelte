<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"

    type Value = string | number
    export let label = ""
    export let options: { value: Value; title?: string; text?: string; icon?: string }[]
    /** the values that are on */
    export let active: Value[] = []
    export let disabled = false

    const dispatch = createEventDispatcher<{ select: Value }>()
</script>

<div class="control" role="group" aria-label={translateText(label, $dictionary)}>
    <span class="label">{translateText(label, $dictionary)}</span>

    <!-- the text that is selected in the editor should still be selected -->
    <div class="buttons" role="none" on:mousedown|preventDefault>
        {#each options as { value, title, text, icon }}
            <button type="button" class:active={active.includes(value)} aria-pressed={active.includes(value)} data-title={translateText(title || "", $dictionary)} {disabled} on:click={() => dispatch("select", value)}>
                {#if icon}<Icon id={icon} size={1} white />{:else}{text ?? value}{/if}
            </button>
        {/each}
    </div>
</div>

<style>
    .control {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .label {
        font-size: 0.72em;
        opacity: 0.8;
        white-space: nowrap;
    }

    .buttons {
        display: flex;
        height: 32px;
        overflow: hidden;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }

    button {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 29px;
        padding: 0 7px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }
    button + button {
        border-inline-start: 1px solid var(--primary-lighter);
    }
    button:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    button.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
    button :global(svg) {
        fill: currentColor;
    }

    /* the icons say enough when there is little room */
    @media screen and (max-width: 1150px), (max-height: 720px) {
        .label {
            display: none;
        }
        .buttons {
            height: 30px;
        }
    }
</style>
