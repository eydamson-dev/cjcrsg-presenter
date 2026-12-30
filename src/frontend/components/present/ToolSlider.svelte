<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"

    /** the key of its text. Empty for a slider that is named by what is above it */
    export let label = ""
    /** the key of a name that is not shown, when there is no label */
    export let title = ""
    export let value: number
    export let min: number
    export let max: number
    export let step = 1
    export let unit = ""
    export let disabled = false

    // "input" while dragging, "change" when it is let go
    const dispatch = createEventDispatcher<{ input: number; change: number }>()

    const send = (type: "input" | "change", e: Event) => dispatch(type, Number((e.target as HTMLInputElement).value))

    // the arrow keys move the slider, and not the slide on the screen
    function keydown(e: KeyboardEvent) {
        if (e.ctrlKey || e.metaKey) return
        e.stopPropagation()
        if (e.key === "Escape") (e.target as HTMLInputElement).blur()
    }
</script>

<label class="toolSlider">
    {#if label}
        <span class="sliderLabel">
            <span class="sliderName" data-title={translateText(label, $dictionary)}>{translateText(label, $dictionary)}</span>
            <b>{value}{unit}</b>
        </span>
    {/if}
    <input type="range" {min} {max} {step} {value} {disabled} aria-label={translateText(label || title, $dictionary)} on:input={(e) => send("input", e)} on:change={(e) => send("change", e)} on:keydown={keydown} />
</label>

<style>
    .toolSlider {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }

    .sliderLabel {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 0.72em;
        opacity: 0.8;
    }
    .sliderName {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    input {
        width: 100%;
        height: 26px;
        margin: 0;
        accent-color: var(--secondary);
        cursor: pointer;
    }
    input:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
