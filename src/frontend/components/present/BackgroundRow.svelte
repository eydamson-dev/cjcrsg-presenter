<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { getFileName, removeExtension } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import PictureButton from "./PictureButton.svelte"
    import { getColorName, toHexColor } from "./textColors"

    /** the picture or video that is used now */
    export let path = ""
    export let color = ""
    export let isSong = false

    const dispatch = createEventDispatcher<{ picture: string; remove: null; color: string }>()

    const COLORS = ["#000000", "#14224D", "#1862AB", "#0C7285", "#123B2E", "#237A33", "#A67600", "#D9480F", "#7A1020", "#A61E4D", "#5F3DC4", "#495057", "#DDE7F0", "#FFFFFF"]

    $: current = toHexColor(color) || "#000000"

    let customElem: HTMLInputElement | undefined
</script>

<div class="row">
    <div class="picture">
        <p><b><T id="present.picture_or_video" /></b> <span class="note"><T id={isSong ? "present.background_all" : "present.background_next"} /></span></p>
        <div class="buttons">
            <PictureButton on:picked={(e) => dispatch("picture", e.detail)}><T id="present.choose" /></PictureButton>
            {#if path}
                <span class="file" title={path}>{removeExtension(getFileName(path))}</span>
                <MaterialButton variant="outlined" style="padding: 7px 12px;" on:click={() => dispatch("remove", null)}><T id="settings.remove" /></MaterialButton>
            {/if}
        </div>
    </div>

    <div class="color" class:hasPicture={!!path}>
        <p>
            <b><T id="edit.background_color" /></b>
            <button type="button" class="link" on:click={() => customElem?.click()}><T id="present.custom_color" /></button>
            <input type="color" bind:this={customElem} value={current.toLowerCase()} tabindex="-1" on:change={(e) => dispatch("color", e.currentTarget.value.toUpperCase())} />
        </p>
        <div class="colors">
            {#each COLORS as swatch}
                <button type="button" class="swatch" class:active={swatch === current} style="background-color: {swatch};" aria-label={getColorName(swatch)} on:click={() => dispatch("color", swatch)} />
            {/each}
        </div>
    </div>
</div>

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 12px 24px;
        padding: 10px 14px;

        background-color: var(--primary);
        border-block: 2px solid var(--secondary);
    }

    p {
        position: relative;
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

    .buttons {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .file {
        max-width: 140px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.85em;
    }

    .color {
        flex: 1;
        min-width: 220px;
        max-width: 300px;
    }
    .colors {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 5px;
    }
    /* the color is behind the picture */
    .hasPicture .colors {
        opacity: 0.5;
    }

    button {
        cursor: pointer;
    }
    .swatch {
        height: 20px;
        border: 1px solid rgb(128 128 128 / 0.5);
        border-radius: 4px;
    }
    .swatch:hover {
        box-shadow: 0 0 0 1px var(--text);
    }
    .swatch.active {
        box-shadow: 0 0 0 3px var(--secondary);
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
