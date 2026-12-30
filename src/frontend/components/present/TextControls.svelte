<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { CustomFont } from "../../../types/Show"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import ColorPalette from "./ColorPalette.svelte"
    import FontPicker from "./FontPicker.svelte"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import type { SlideBackground } from "./slideBackground"
    import { getColorName, toHexColor } from "./textColors"
    import type { TextChange, TextStyles } from "./textStyles"
    import { toolWindow } from "./ToolColor.svelte"

    export let styles: TextStyles
    export let background: SlideBackground
    export let showFonts: CustomFont[] = []
    export let disabled = false
    /** there is no text to change yet */
    export let isNew = false

    /** the fonts and colors open over the page, for tools that scroll or have a set height */
    export let floating = false

    /** songs only: the most lines any slide has */
    export let linesPerSlide: number | null = null
    export let canSplit = true
    /** null where there is no auto size to choose */
    export let autoSize: string | null = null

    const dispatch = createEventDispatcher<{ change: TextChange; lines: number; autoSize: string }>()
    const change = (key: TextChange["key"], value: string | number, relative = false) => dispatch("change", { key, value, relative })

    const SIZE_STEP = 10

    let sizeElem: HTMLInputElement | undefined
    function typeSize() {
        const size = Number(sizeElem?.value)
        if (size && size !== styles.size) change("font-size", size)
        else if (sizeElem) sizeElem.value = String(styles.size)
    }
    function sizeKeydown(e: KeyboardEvent) {
        // don't clear or change what is on screen
        e.stopPropagation()
        if (e.key === "Enter" || e.key === "Escape") sizeElem?.blur()
    }

    $: styleButtons = [
        { value: "bold", key: "font-weight", on: "bold", icon: "bold", title: "edit._title_bold" },
        { value: "italic", key: "font-style", on: "italic", icon: "italic", title: "edit._title_italic" },
        { value: "underline", key: "text-decoration", on: "underline", icon: "underline", title: "edit._title_underline" }
    ] as const
    function toggleStyle(id: string | number) {
        const button = styleButtons.find(({ value }) => value === id)
        if (button) change(button.key, styles[button.value] ? "" : button.on)
    }

    const HORIZONTAL = [
        { value: "start", icon: "alignLeft", title: "edit._title_left" },
        { value: "center", icon: "alignCenter", title: "edit._title_center" },
        { value: "end", icon: "alignRight", title: "edit._title_right" }
    ]
    const VERTICAL = [
        { value: "start", icon: "alignTop", title: "edit._title_top" },
        { value: "center", icon: "alignMiddle", title: "edit._title_center" },
        { value: "end", icon: "alignBottom", title: "edit._title_bottom" }
    ]
    const AUTO_SIZES = [
        { value: "none", key: "main.none", title: "edit.auto_size" },
        { value: "shrinkToFit", key: "present.shrink", title: "edit.shrink_to_fit" },
        { value: "growToFit", key: "present.grow", title: "edit.grow_to_fit" }
    ]
    $: autoSizes = AUTO_SIZES.map(({ value, key, title }) => ({ value, title, text: translateText(key, $dictionary) }))
    const LETTERS = [
        { value: "", text: "Abc", title: "present.letters_typed" },
        { value: "uppercase", text: "ABC", title: "present.letters_upper" },
        { value: "lowercase", text: "abc", title: "present.letters_lower" }
    ]

    $: color = toHexColor(styles.color)
    let paletteOpened = false
    let colorElem: HTMLButtonElement
    $: styleDisabled = disabled || isNew
    $: if (styleDisabled) paletteOpened = false
</script>

<div class="controls">
    <slot />
    <FontPicker value={styles.font} {showFonts} {floating} disabled={styleDisabled} on:change={(e) => change("font-family", e.detail)} />

    <div class="control">
        <span class="label"><T id="present.size" /></span>
        <div class="size">
            <button type="button" aria-label="{translateText('present.size', $dictionary)} -" disabled={styleDisabled} on:mousedown|preventDefault on:click={() => change("font-size", -SIZE_STEP, true)}>−</button>
            <input bind:this={sizeElem} value={styles.size} inputmode="numeric" aria-label={translateText("present.size", $dictionary)} disabled={styleDisabled} on:focus={() => sizeElem?.select()} on:keydown={sizeKeydown} on:blur={typeSize} />
            <button type="button" aria-label="{translateText('present.size', $dictionary)} +" disabled={styleDisabled} on:mousedown|preventDefault on:click={() => change("font-size", SIZE_STEP, true)}>+</button>
        </div>
    </div>

    <div class="control">
        <span class="label"><T id="edit.color" /></span>
        <button type="button" class="color" class:paletteOpened bind:this={colorElem} aria-expanded={paletteOpened} disabled={styleDisabled} on:mousedown|preventDefault on:click={() => (paletteOpened = !paletteOpened)}>
            <span class="swatch" style="background: {styles.color};" />
            <span class="name"
                >{#if color}<T id="present.color_{getColorName(color)}" />{:else}<T id="present.custom_color" />{/if}</span
            >
            <i />
        </button>
    </div>
</div>

<div class="controls second">
    <SegmentedButtons label="present.style" options={[...styleButtons]} active={styleButtons.filter(({ value }) => styles[value]).map(({ value }) => value)} disabled={styleDisabled} on:select={(e) => toggleStyle(e.detail)} />
    {#if autoSize !== null}
        <SegmentedButtons label="edit.auto_size" options={autoSizes} active={[autoSize]} disabled={styleDisabled} on:select={(e) => dispatch("autoSize", String(e.detail))} />
    {/if}
    <SegmentedButtons label="present.left_right" options={HORIZONTAL} active={[styles.horizontal]} disabled={styleDisabled} on:select={(e) => change("text-align", e.detail)} />
    <SegmentedButtons label="present.up_down" options={VERTICAL} active={[styles.vertical]} disabled={styleDisabled} on:select={(e) => change("align-items", e.detail)} />
    <SegmentedButtons label="present.letters" options={LETTERS} active={[styles.letters]} disabled={styleDisabled} on:select={(e) => change("text-transform", e.detail)} />
    {#if linesPerSlide !== null}
        <SegmentedButtons label="create_show.lines_per_slide" options={[1, 2, 3, 4].map((value) => ({ value }))} active={[linesPerSlide]} disabled={disabled || !canSplit} on:select={(e) => dispatch("lines", Number(e.detail))} />
    {/if}
</div>

{#if paletteOpened && floating}
    <div class="floatWindow" use:toolWindow={{ anchor: colorElem, close: () => (paletteOpened = false) }}>
        <ColorPalette value={styles.color} {background} on:change={(e) => change("color", e.detail)} />
    </div>
{:else if paletteOpened}
    <ColorPalette value={styles.color} {background} on:change={(e) => change("color", e.detail)} />
{/if}

<style>
    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 14px;
        padding: 8px 14px 0;
    }
    .controls.second {
        padding-bottom: 10px;
    }

    .control {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }

    .size,
    .color {
        display: flex;
        align-items: center;
        height: 32px;

        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        overflow: hidden;
    }

    button {
        font: inherit;
        color: var(--text);
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .size button {
        width: 34px;
        height: 100%;
        font-size: 1.1em;
        background: none;
        border: none;
    }
    .size button:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .size input {
        width: 46px;
        height: 100%;

        font: inherit;
        font-size: 0.9em;
        text-align: center;
        color: var(--text);
        background: none;
        border: none;
        border-inline: 1px solid var(--primary-lighter);
        user-select: text;
    }

    .color {
        gap: 8px;
        width: 130px;
        padding: 0 9px;
        font-size: 0.9em;
    }
    .color.paletteOpened {
        border-color: var(--secondary);
    }
    .swatch {
        width: 32px;
        height: 18px;
        flex-shrink: 0;
        border: 1px solid rgb(128 128 128 / 0.5);
        border-radius: 3px;
    }
    .name {
        flex: 1;
        overflow: hidden;
        text-align: start;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    i {
        border: 4px solid transparent;
        border-top: 5px solid var(--text);
        border-bottom: none;
        opacity: 0.7;
    }

    .floatWindow {
        position: fixed;
        z-index: 20;
        width: max-content;
        max-width: calc(100vw - 28px);
        overflow: hidden auto;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    .floatWindow :global(.palette) {
        background: none;
        border: none;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .controls {
            gap: 6px;
        }
        .controls.second {
            padding-bottom: 8px;
        }
        .label,
        .name {
            display: none;
        }
        .color {
            width: auto;
        }
        .size button {
            width: 28px;
        }
        .size input {
            width: 40px;
        }
        /* the font, size and color stay on one line */
        .controls :global(.control) {
            min-width: 0;
        }
        .controls :global(.fontControl) {
            min-width: var(--font-min-width, 0);
        }
    }
</style>
