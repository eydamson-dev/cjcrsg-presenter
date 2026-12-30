<script lang="ts">
    import { createEventDispatcher } from "svelte"

    export let value: number
    export let min: number
    export let max: number
    /** no room for the slider next to the text */
    export let isNarrow = false

    const dispatch = createEventDispatcher<{ change: number }>()
    function setSize(newSize: number) {
        newSize = Math.max(min, Math.min(max, newSize))
        if (newSize !== value) dispatch("change", newSize)
    }
</script>

<div class="size">
    <button type="button" disabled={value <= min} aria-label="-" on:click={() => setSize(value - 1)}>−</button>
    {#if !isNarrow}
        <input type="range" {min} {max} step="1" {value} aria-label="size" on:input={(e) => setSize(Number(e.currentTarget.value))} on:change={(e) => e.currentTarget.blur()} on:click={(e) => e.currentTarget.blur()} />
    {/if}
    <button type="button" disabled={value >= max} aria-label="+" on:click={() => setSize(value + 1)}>+</button>
</div>

<style>
    .size {
        display: flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
    }
    .size button {
        width: 26px;
        height: 26px;

        font-size: 1.2em;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    .size button:hover {
        background-color: var(--hover);
    }
    .size button:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .size input {
        width: 80px;
        accent-color: var(--secondary);
        cursor: pointer;
    }
</style>
