<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import { addFilterString } from "../edit/scripts/textStyle"
    import { itemBoxes } from "../edit/values/boxes"
    import { getShapeOutsideStyle, parseShapeOutsideValue } from "../edit/scripts/shapeOutside"
    import { itemSections } from "../edit/values/item"
    import { getFilters, getStyles } from "../helpers/style"
    import T from "../helpers/T.svelte"
    import MaterialNumberInput from "../inputs/MaterialNumberInput.svelte"
    import MaterialTextarea from "../inputs/MaterialTextarea.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import type { CommonChange, CommonValues } from "./commonTools"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import { toolWindow } from "./ToolColor.svelte"

    // the numbers, and the tools that are used rarely

    export let anchor: HTMLElement
    export let style: string | undefined
    export let values: CommonValues
    /** words can go around something */
    export let isText = false
    export let playing: { volume: number; speed: number } | null = null

    const dispatch = createEventDispatcher<{ change: CommonChange; close: void; playing: { volume?: number; speed?: number } }>()
    const send = (change: CommonChange) => dispatch("change", change)

    // PLACE AND SIZE

    // the limits are percent of the slide, the values are pixels of it
    const place = itemSections.position.inputs.flat()
    const BOX = [
        { key: "left", label: "screen.left", full: 1920 },
        { key: "top", label: "screen.top", full: 1080 },
        { key: "width", label: "screen.width", full: 1920 },
        { key: "height", label: "screen.height", full: 1080 }
    ] as const
    const boxFields = BOX.map((field) => {
        const limits: any = place.find((a) => a.key === field.key)!.values
        return { ...field, min: Math.round((limits.min / 100) * field.full), max: Math.round((limits.max / 100) * field.full) }
    })

    const transforms = itemSections.transform.inputs.flat()
    const getDegrees = (key: string) => (transforms.find((a) => a.key === key)!.values as any).max as number
    const turns = [
        { key: "rotate", label: "present.rotate", max: getDegrees("rotate") },
        { key: "tilt", label: "edit.tilt", max: getDegrees("rotateX") }
    ] as const

    let keepShape = true

    function typed(key: "left" | "top" | "width" | "height" | "rotate" | "tilt", value: number) {
        // a field also sends its value when it was not changed
        if (value === values[key]) return
        send({ key, value, keepShape: keepShape && (key === "width" || key === "height") })
    }

    // VIDEO

    const videoInputs = itemBoxes.media!.sections.default.inputs.flat()
    const getVideoInput = (id: string): any => videoInputs.find((a) => a.id === id)!
    const volumeInput = getVideoInput("volume")
    const speedInput = getVideoInput("speed")

    // the volume is shown as percent
    function setVolume(value: number) {
        if (playing && value !== Math.round(playing.volume * volumeInput.multiplier)) dispatch("playing", { volume: value / volumeInput.multiplier })
    }
    function setSpeed(value: number) {
        if (playing && value !== playing.speed) dispatch("playing", { speed: value })
    }

    // BORDER

    const borderStyle = itemSections.border.inputs.flat().find((a) => a.key === "border-style")!
    // the others have buttons with the border
    const borderLines: { value: string; label: string }[] = (borderStyle.values as any).options
    const LINES = borderLines.filter(({ value }) => !["solid", "dashed", "dotted"].includes(value))
    $: lines = LINES.map(({ value, label }) => ({ value, text: translateText(label, $dictionary) }))

    // TEXT AROUND THE ITEM

    const shapeInputs = itemSections.shape_outside.inputs.flat()

    $: shape = parseShapeOutsideValue(getStyles(style)["shape-outside"], style)
    $: shapeFields = shapeInputs.map((input: any) => ({
        label: input.values.label as string,
        index: input.valueIndex as number,
        value: parseFloat(shape[input.valueIndex] ?? input.value),
        min: input.values.min as number,
        max: input.values.max as number
    }))
    $: shapeSize = shapeFields.find(({ index }) => index === 0)?.value || 0

    function setShape(index: number, value: number) {
        if (shapeFields.find((a) => a.index === index)?.value === value) return
        const next = [0, 1, 2, 3].map((i) => (i === index ? value : shapeFields.find((a) => a.index === i)!.value))
        send({ key: "style", name: "shape-outside", value: getShapeOutsideStyle(next[0], next[1], next[2], next[3], style) })
    }

    // BEHIND THE BOX

    // blur has its slider with the color behind
    const filterInputs: any[] = itemSections.backdrop_filters.inputs.flat().filter((a) => a.key !== "blur")
    const FILTER_NAMES: { [key: string]: string } = { "hue-rotate": "present.change_colors", grayscale: "present.color_gray", saturate: "present.color_strength" }

    $: backdrop = getStyles(style)["backdrop-filter"] || ""
    $: filters = filterInputs.map((input) => {
        const stored = parseFloat(getFilters(backdrop)[input.key] ?? "")
        const factor = input.multiplier || 1
        return {
            input,
            label: FILTER_NAMES[input.key] || input.values.label,
            value: Number(((isNaN(stored) ? input.value : stored) * factor).toFixed(2)),
            max: input.values.max as number
        }
    })

    function setFilter(input: any, value: number) {
        if (filters.find((a) => a.input === input)?.value === value) return
        const stored = value / (input.multiplier || 1)
        const written = stored === input.value ? null : `${stored}${input.extension || ""}`
        send({ key: "style", name: "backdrop-filter", value: addFilterString(backdrop, [input.key, written]) })
    }

    // CSS

    $: css = (style || "")
        .split(";")
        .map((a) => a.trim())
        .filter(Boolean)
        .sort()
        .map((a) => `${a};`)
        .join("\n")

    function setCss(text: string) {
        const value = text.replaceAll("\n", "")
        if (value !== css.replaceAll("\n", "")) send({ key: "css", value })
    }
</script>

<div class="floatWindow" use:toolWindow={{ anchor, close: () => dispatch("close") }}>
    <div class="fields">
        {#each boxFields as { key, label, min, max }}
            <MaterialNumberInput {label} value={values[key]} {min} {max} on:change={(e) => typed(key, e.detail)} />
        {/each}
        {#each turns as { key, label, max }}
            <MaterialNumberInput {label} value={values[key]} min={-max} {max} on:change={(e) => typed(key, e.detail)} />
        {/each}
        <div class="wide">
            <MaterialToggleSwitch label="present.keep_shape" checked={keepShape} on:change={(e) => (keepShape = e.detail)} />
        </div>
    </div>

    {#if playing}
        <div class="part fields">
            <div class="wide">
                <MaterialNumberInput label={volumeInput.values.label} value={Math.round(playing.volume * volumeInput.multiplier)} min={volumeInput.values.min} max={volumeInput.values.max} on:change={(e) => setVolume(e.detail)} />
            </div>
            <div class="wide">
                <MaterialNumberInput label={speedInput.values.label} value={playing.speed} min={speedInput.values.min} max={speedInput.values.max} step={speedInput.values.step} on:change={(e) => setSpeed(e.detail)} />
            </div>
        </div>
    {/if}

    <div class="part">
        <SegmentedButtons label="present.line" options={lines} active={values.borderWidth ? [values.borderLine] : []} on:select={(e) => send({ key: "borderLine", value: String(e.detail) })} />
    </div>

    <div class="part">
        <MaterialToggleSwitch label="present.shadow_inside" checked={values.shadowInside} on:change={(e) => send({ key: "shadowInside", value: e.detail })} />
    </div>

    {#if isText}
        <div class="part">
            <span class="title"><T id="present.text_around" /></span>
            <div class="fields four">
                {#each shapeFields as { label, index, value, min, max }}
                    <MaterialNumberInput {label} {value} {min} {max} disabled={index > 0 && !shapeSize} on:change={(e) => setShape(index, e.detail)} />
                {/each}
            </div>
        </div>
    {/if}

    <div class="part">
        <span class="title"><T id="present.filters_behind" /></span>
        <div class="fields three">
            {#each filters as { input, label, value, max }}
                <MaterialNumberInput {label} {value} {max} on:change={(e) => setFilter(input, e.detail)} />
            {/each}
        </div>
    </div>

    <div class="part">
        <MaterialTextarea label="CSS" value={css} rows={5} on:change={(e) => setCss(e.detail)} />
    </div>
</div>

<style>
    .floatWindow {
        position: fixed;
        z-index: 20;
        width: 490px;
        max-width: calc(100vw - 28px);
        overflow: hidden auto;
        padding: 10px 12px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }

    .fields {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
    }
    .fields.three {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .wide {
        grid-column: span 2;
    }

    .part {
        margin-top: 10px;
    }
    .title {
        display: block;
        margin-bottom: 5px;
        font-size: 0.85em;
        font-weight: 600;
    }
</style>
