<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { special } from "../../stores"
    import T from "../helpers/T.svelte"
    import type { SlideBackground } from "./slideBackground"
    import { addRecent, getColorName, isLightColor, suggestTextColors, TEXT_COLORS, toHexColor } from "./textColors"

    export let value: string
    /** what the suggested colors have to be read on */
    export let background: SlideBackground = { type: "color", color: "#000000" }
    /** for colors that are not for words */
    export let onlyAll = false

    const dispatch = createEventDispatcher<{ change: string }>()

    $: current = toHexColor(value)
    $: suggested = suggestTextColors(background.color)
    $: recent = ($special.recentColors || []).slice(0, 6)

    function select(color: string) {
        special.update((a) => ({ ...a, recentColors: addRecent(a.recentColors, color) }))
        dispatch("change", color)
    }

    let customElem: HTMLInputElement | undefined
</script>

<div class="palette">
    {#if !onlyAll}
        <div class="suggested">
            <p>
                <b><T id="present.suggested" /></b>
                <span class="note">
                    <T id="present.easy_to_read_on" />
                    {#if background.type === "color"}
                        <span class="lowercase"><T id="present.color_{getColorName(background.color)}" /></span>
                    {:else}
                        <T id="present.{isLightColor(background.color) ? 'light' : 'dark'}_{background.type}" />
                    {/if}
                </span>
            </p>

            <div class="samples">
                {#each suggested as color}
                    <button type="button" class="sample" class:active={color === current} style="color: {color};background-color: {background.color};" aria-label={getColorName(color)} on:mousedown|preventDefault on:click={() => select(color)}>Aa</button>
                {/each}
            </div>

            {#if recent.length}
                <div class="recent">
                    <span class="note"><T id="present.used_recently" /></span>
                    {#each recent as color}
                        <button type="button" class="swatch" class:active={color === current} style="background-color: {color};" aria-label={getColorName(color)} on:mousedown|preventDefault on:click={() => select(color)} />
                    {/each}
                </div>
            {/if}
        </div>
    {/if}

    <div class="all">
        <p>
            <b><T id="present.all_colors" /></b>
            <button type="button" class="link" on:click={() => customElem?.click()}><T id="present.custom_color" /></button>
            <input type="color" bind:this={customElem} value={(current || "#FFFFFF").toLowerCase()} tabindex="-1" on:change={(e) => select(e.currentTarget.value.toUpperCase())} />
        </p>

        <div class="colors">
            {#each TEXT_COLORS.flat() as color}
                <button type="button" class="swatch" class:active={color === current} style="background-color: {color};" aria-label={getColorName(color)} on:mousedown|preventDefault on:click={() => select(color)} />
            {/each}
        </div>

        <slot />
    </div>
</div>

<style>
    .palette {
        display: flex;
        flex-wrap: wrap;
        gap: 12px 22px;
        padding: 10px 14px;

        background-color: var(--primary);
        border-block: 2px solid var(--secondary);
    }

    p {
        display: flex;
        align-items: baseline;
        gap: 7px;
        margin-bottom: 7px;
        font-size: 0.85em;
    }

    .note {
        font-size: 0.92em;
        opacity: 0.75;
    }
    .recent .note {
        font-size: 0.8em;
        margin-inline-end: 3px;
    }
    .lowercase {
        text-transform: lowercase;
    }

    .samples,
    .recent {
        display: flex;
        align-items: center;
        gap: 7px;
    }
    .recent {
        gap: 5px;
        margin-top: 9px;
    }

    button {
        cursor: pointer;
    }

    .sample {
        width: 42px;
        height: 40px;

        font: inherit;
        font-size: 1.1em;
        font-weight: bold;
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
    }

    .swatch {
        width: 24px;
        height: 22px;
        border: 1px solid rgb(128 128 128 / 0.4);
        border-radius: 4px;
    }
    .recent .swatch {
        width: 20px;
        height: 20px;
    }

    .sample:hover,
    .swatch:hover {
        filter: brightness(1.1);
        box-shadow: 0 0 0 1px var(--text);
    }
    .sample.active,
    .swatch.active {
        box-shadow: 0 0 0 3px var(--secondary);
    }

    .all {
        flex: 1;
        min-width: 252px;
        max-width: 290px;
    }
    .all p {
        position: relative;
    }
    .colors {
        display: grid;
        grid-template-columns: repeat(9, 1fr);
        gap: 5px;
    }
    .colors .swatch {
        width: 100%;
    }

    .link {
        margin-inline-start: auto;
        font: inherit;
        font-size: 0.95em;
        color: var(--secondary);
        background: none;
        border: none;
    }
    .link:hover {
        text-decoration: underline;
    }

    /* only opens the color window */
    input[type="color"] {
        position: absolute;
        inset-inline-end: 0;
        bottom: 0;
        width: 1px;
        height: 1px;
        opacity: 0;
        pointer-events: none;
    }
</style>
