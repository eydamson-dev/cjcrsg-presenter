<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import { COLOR_KEYS, getColorTool, readColor, resetColor, setColor, type ColorKey } from "./colorTools"
    import ToolRow from "./ToolRow.svelte"
    import ToolSlider from "./ToolSlider.svelte"

    // the row "Colors": a button for each tool, and one slider for the picked one. The slot is beside the buttons

    /** the CSS "filter" text */
    export let filter = ""
    export let tools: ColorKey[] = COLOR_KEYS
    export let disabled = false

    // the new text, "input" while dragging and "change" at the end
    const dispatch = createEventDispatcher<{ input: string; change: string }>()

    let picked: ColorKey = "brightness"
    $: current = tools.includes(picked) ? picked : tools[0]

    $: list = tools.map((key) => {
        const tool = getColorTool(key)
        const value = readColor(filter, key)
        return { ...tool, value, isChanged: value !== tool.normal }
    })
    $: tool = list.find(({ key }) => key === current)
</script>

<ToolRow name="media.colors">
    {#if tool}
        <div class="grid">
            <div class="buttons" role="group" aria-label={translateText("media.colors", $dictionary)} on:mousedown|preventDefault>
                {#each list as { key, name, unit, value, isChanged } (key)}
                    <button type="button" class:active={current === key} class:changed={isChanged} aria-pressed={current === key} {disabled} on:click={() => (picked = key)}>
                        <T id={name} /> <span class="value">{value}{unit}</span>
                    </button>
                {/each}
            </div>
            <div class="beside"><slot /></div>

            <div class="slider">
                <ToolSlider title={tool.name} value={tool.value} min={tool.min} max={tool.max} {disabled} on:input={(e) => dispatch("input", setColor(filter, current, e.detail))} on:change={(e) => dispatch("change", setColor(filter, current, e.detail))} />
            </div>

            <button type="button" class="reset" disabled={disabled || !tool.isChanged} on:mousedown|preventDefault on:click={() => dispatch("change", resetColor(filter, current))}><T id="actions.reset" /></button>
        </div>
    {/if}
</ToolRow>

<style>
    /* the slider is as wide as the buttons */
    .grid {
        display: grid;
        grid-template-columns: minmax(0, max-content) auto;
        align-items: center;
        gap: 9px 14px;
        max-width: 100%;
    }
    .buttons {
        grid-column: 1;
        display: flex;
        flex-wrap: wrap;
        min-height: 32px;
        overflow: hidden;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .beside {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
    }
    .slider {
        grid-column: 1;
        min-width: 0;
    }

    .buttons button {
        flex: 1 0 auto;
        min-height: 30px;
        padding: 0 11px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background: none;
        border: none;
        border-inline-end: 1px solid var(--primary-lighter);
        cursor: pointer;
    }
    .buttons button:last-child {
        border-inline-end: none;
    }
    .buttons button:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    .buttons button.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    .value {
        margin-inline-start: 4px;
        opacity: 0.75;
    }
    .buttons button.changed:not(.active) .value {
        font-weight: 700;
        color: var(--secondary);
        opacity: 1;
    }

    .reset {
        justify-self: start;
        font: inherit;
        font-size: 0.85em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .reset:hover:not(:disabled) {
        text-decoration: underline;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
