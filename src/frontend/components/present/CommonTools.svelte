<script lang="ts" context="module">
    // kept, so it can be pasted into another song or presentation
    let copied: string | null = null
</script>

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary, outputs, styles } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getResolution } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import CommonEditWindow from "./CommonEditWindow.svelte"
    import { COMMON_LIMITS, copyCommon, getQuickLook, QUICK_LOOKS, readCommon, type CommonChange, type CommonTool, type PlaceTool } from "./commonTools"
    import type { ItemAction } from "./itemActions"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import ToolColor from "./ToolColor.svelte"
    import ToolSlider from "./ToolSlider.svelte"

    // The Common tab: the box around an item, and how it stands on the slide.

    /** the CSS text of the first chosen box */
    export let style: string | undefined
    /** the same from when the tab was opened: Size counts from it */
    export let opened: string | undefined = undefined
    export let kind: "song" | "slide" | "file"
    export let isText = kind === "song"
    export let disabled = false

    // only on a slide
    /** something is selected, or there is only one item */
    export let canArrange = false
    /** there are other items to be in front of */
    export let canLayer = false
    export let hasCopied = false
    export let canPasteToAll = true
    /** of a video, for the exact numbers */
    export let playing: { volume: number; speed: number } | null = null

    const dispatch = createEventDispatcher<{ change: CommonChange; action: ItemAction; playing: { volume?: number; speed?: number } }>()
    const send = (change: CommonChange) => dispatch("change", change)
    type SliderKey = keyof typeof COMMON_LIMITS
    const slide = (key: SliderKey, value: number) => send({ key, value })

    $: values = readCommon(style, opened ?? style)
    $: resolution = getResolution(null, { $outputs, $styles })

    const getOptions = (tool: CommonTool, _updater: any) => Object.keys(QUICK_LOOKS[tool]).map((name) => ({ value: name, text: translateText(name === "blue" ? "present.color_blue" : `present.${name}`) }))
    const TOOLS: CommonTool[] = ["behind", "border", "shadow"]
    $: quick = Object.fromEntries(TOOLS.map((tool) => [tool, getOptions(tool, $dictionary)]))
    const setQuick = (tool: CommonTool, name: string | number) => send({ key: "quick", tool, name: String(name) })

    const LINES = [
        { value: "solid", icon: "lineSolid", title: "borders.solid" },
        { value: "dashed", icon: "lineDashed", title: "borders.dashed" },
        { value: "dotted", icon: "lineDotted", title: "borders.dotted" }
    ]

    // TRANSFORM

    const TURNS = [
        { value: -90, icon: "turnLeft", title: "present.turn_left" },
        { value: 90, icon: "turnRight", title: "present.turn_right" },
        { value: 180, text: "180°", title: "present.turn_half" }
    ]
    const FLIPS = [
        { value: "X", icon: "flip_horizontal", title: "media.flip_horizontally" },
        { value: "Y", icon: "flip_vertical", title: "media.flip_vertically" }
    ]
    $: places = [
        { value: "fit", text: translateText("media.fit", $dictionary) },
        { value: "stretch", text: translateText("present.stretch", $dictionary) },
        { value: "center", text: translateText("present.center", $dictionary) },
        { value: "centerX", icon: "placeCenter", title: "present.center_left_right" },
        { value: "centerY", icon: "alignMiddle", title: "present.center_up_down" }
    ]
    $: actions = [
        { value: "edit", text: translateText("present.edit_more", $dictionary) },
        { value: "copy", text: translateText("actions.copy", $dictionary) },
        { value: "paste", text: translateText("actions.paste", $dictionary) },
        { value: "reset", text: translateText("actions.reset", $dictionary) }
    ]

    const getActions = (names: { [action in ItemAction]?: string }, _updater: any) => Object.entries(names).map(([value, name]) => ({ value, text: translateText(name, $dictionary) }))
    $: layers = getActions({ front: "present.in_front", back: "present.behind" }, $dictionary)
    $: itemActions = getActions({ duplicate: "actions.duplicate", delete: "actions.delete" }, $dictionary)
    $: styleActions = getActions({ copyStyle: "present.copy_style", resetStyle: "present.reset_style" }, $dictionary)
    $: pasteActions = getActions({ pasteStyle: "actions.paste", ...(canPasteToAll ? { pasteToAll: "present.to_all_slides" } : {}) }, $dictionary)
    const act = (id: string | number) => dispatch("action", id as ItemAction)

    const setPlace = (to: string | number) => send({ key: "place", to: String(to) as PlaceTool, slide: resolution })

    let editAnchor: HTMLElement
    let editOpened = false
    $: if (disabled) editOpened = false

    function action(id: string | number) {
        if (id === "edit") editOpened = !editOpened
        else if (id === "reset") send({ key: "reset" })
        else if (id === "copy") {
            copied = copyCommon(style)
            newToast("actions.copied")
        } else if (copied === null) newToast("present.nothing_copied")
        else send({ key: "paste", copied })
    }
</script>

<!-- "editTools" keeps the text and the item selected -->
<div class="commonTools editTools">
    <div class="parts">
        <div class="part box">
            <span class="partName"><T id="present.box" /></span>

            <div class="line">
                <div class="quick">
                    <SegmentedButtons label="present.color_behind" options={quick.behind} active={[getQuickLook(values, "behind")]} {disabled} on:select={(e) => setQuick("behind", e.detail)} />
                </div>
                <ToolColor name="present.color_behind" color={values.behindColor} strength={values.behindStrength} {disabled} on:color={(e) => send({ key: "behindColor", value: e.detail })} on:strength={(e) => slide("behindStrength", e.detail)} />
                <div class="slider"><ToolSlider label="present.strength" unit="%" value={values.behindStrength} {...COMMON_LIMITS.behindStrength} {disabled} on:input={(e) => slide("behindStrength", e.detail)} /></div>
                <div class="slider"><ToolSlider label="present.blur_behind" value={values.behindBlur} {...COMMON_LIMITS.behindBlur} {disabled} on:input={(e) => slide("behindBlur", e.detail)} /></div>
                <div class="slider"><ToolSlider label="edit.opacity" unit="%" value={values.opacity} {...COMMON_LIMITS.opacity} {disabled} on:input={(e) => slide("opacity", e.detail)} /></div>
                {#if kind !== "file"}
                    <div class="slider"><ToolSlider label="present.inner_space" value={values.space} {...COMMON_LIMITS.space} {disabled} on:input={(e) => slide("space", e.detail)} /></div>
                {/if}
            </div>

            <div class="line">
                <div class="quick">
                    <SegmentedButtons label="edit.border" options={quick.border} active={[getQuickLook(values, "border")]} {disabled} on:select={(e) => setQuick("border", e.detail)} />
                </div>
                <ToolColor name="edit.border" color={values.borderColor} strength={values.borderStrength} {disabled} on:color={(e) => send({ key: "borderColor", value: e.detail })} on:strength={(e) => slide("borderStrength", e.detail)} />
                <div class="slider"><ToolSlider label="present.thickness" value={values.borderWidth} {...COMMON_LIMITS.borderWidth} {disabled} on:input={(e) => slide("borderWidth", e.detail)} /></div>
                <div class="slider lines">
                    <SegmentedButtons label="present.line" options={LINES} active={[values.borderLine]} {disabled} on:select={(e) => send({ key: "borderLine", value: String(e.detail) })} />
                </div>
                <div class="slider"><ToolSlider label="present.corners" value={values.corners} {...COMMON_LIMITS.corners} {disabled} on:input={(e) => slide("corners", e.detail)} /></div>
            </div>

            <div class="line">
                <div class="quick">
                    <SegmentedButtons label="edit.shadow" options={quick.shadow} active={[getQuickLook(values, "shadow")]} {disabled} on:select={(e) => setQuick("shadow", e.detail)} />
                </div>
                <ToolColor name="edit.shadow" color={values.shadowColor} strength={values.shadowStrength} {disabled} on:color={(e) => send({ key: "shadowColor", value: e.detail })} on:strength={(e) => slide("shadowStrength", e.detail)} />
                <div class="slider"><ToolSlider label="present.softness" value={values.shadowSoft} {...COMMON_LIMITS.shadowSoft} {disabled} on:input={(e) => slide("shadowSoft", e.detail)} /></div>
                <div class="slider"><ToolSlider label="present.size" value={values.shadowSize} {...COMMON_LIMITS.shadowSize} {disabled} on:input={(e) => slide("shadowSize", e.detail)} /></div>
                <div class="slider"><ToolSlider label="present.left_right" value={values.shadowX} {...COMMON_LIMITS.shadowX} {disabled} on:input={(e) => slide("shadowX", e.detail)} /></div>
                <div class="slider"><ToolSlider label="present.up_down" value={values.shadowY} {...COMMON_LIMITS.shadowY} {disabled} on:input={(e) => slide("shadowY", e.detail)} /></div>
            </div>
        </div>

        <div class="part transform">
            <span class="partName"><T id="edit.transform" /></span>

            <div class="line buttons">
                <SegmentedButtons label="present.turn" options={TURNS} {disabled} on:select={(e) => send({ key: "turn", by: Number(e.detail) })} />
                <SegmentedButtons label="media.flip" options={FLIPS} active={[values.flipX ? "X" : "", values.flipY ? "Y" : ""]} {disabled} on:select={(e) => send({ key: "flip", axis: e.detail === "X" ? "X" : "Y" })} />
                {#if kind !== "file"}
                    <SegmentedButtons label="present.on_slide" options={places} {disabled} on:select={(e) => setPlace(e.detail)} />
                {/if}
                <div bind:this={editAnchor}>
                    <SegmentedButtons label="present.edit_and_copy" options={actions} active={editOpened ? ["edit"] : []} {disabled} on:select={(e) => action(e.detail)} />
                </div>
            </div>

            <div class="line">
                <div class="wide"><ToolSlider label="present.size" unit="%" value={values.size} {...COMMON_LIMITS.size} {disabled} on:input={(e) => slide("size", e.detail)} /></div>
                <div class="wide"><ToolSlider label="present.rotate" unit="°" value={values.rotate} {...COMMON_LIMITS.rotate} {disabled} on:input={(e) => slide("rotate", e.detail)} /></div>
                <div class="wide"><ToolSlider label="edit.tilt" unit="°" value={values.tilt} {...COMMON_LIMITS.tilt} {disabled} on:input={(e) => slide("tilt", e.detail)} /></div>
                <div class="wide"><ToolSlider label="edit.perspective" value={values.perspective} {...COMMON_LIMITS.perspective} {disabled} on:input={(e) => slide("perspective", e.detail)} /></div>
            </div>

            {#if kind === "slide"}
                <div class="line buttons">
                    <SegmentedButtons label="present.layer" options={layers} disabled={disabled || !canArrange || !canLayer} on:select={(e) => act(e.detail)} />
                    <SegmentedButtons label="present.this_item" options={itemActions} disabled={disabled || !canArrange} on:select={(e) => act(e.detail)} />
                    <SegmentedButtons label="present.whole_style" options={styleActions} {disabled} on:select={(e) => act(e.detail)} />
                    <!-- its place is kept, so nothing moves when a style is copied -->
                    <div class:noCopy={!hasCopied}>
                        <SegmentedButtons label="present.copied_style" options={pasteActions} disabled={disabled || !hasCopied} on:select={(e) => act(e.detail)} />
                    </div>
                </div>
            {/if}
        </div>
    </div>

    {#if editOpened}
        <CommonEditWindow anchor={editAnchor} {style} {values} {isText} {playing} on:playing={(e) => dispatch("playing", e.detail)} on:change={(e) => send(e.detail)} on:close={() => (editOpened = false)} />
    {/if}
</div>

<style>
    .commonTools {
        padding: 8px 14px 10px;
        overflow: hidden;
    }

    /* the line between the parts is cut off when one is under the other */
    .parts {
        display: flex;
        flex-wrap: wrap;
        gap: 12px 0;
        margin-inline-start: -21px;
    }
    .part {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        padding-inline: 20px 0;
        border-inline-start: 1px solid var(--primary-lighter);
    }
    /* side by side from about 1080px */
    .box {
        flex: 0 1 676px;
        padding-inline-end: 14px;
    }
    .transform {
        flex: 1 1 420px;
    }

    .partName {
        font-size: 0.88em;
        font-weight: 600;
        color: var(--secondary);
    }

    .line {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 8px 12px;
    }
    .line.buttons {
        gap: 8px 17px;
    }
    .noCopy {
        visibility: hidden;
    }
    .quick {
        flex: 0 0 194px;
    }
    .quick :global(.buttons button) {
        flex: 1;
    }
    .slider {
        flex: 1 1 70px;
        max-width: 85px;
    }
    /* as high as the buttons, so all names are on one line */
    .slider :global(input),
    .wide :global(input) {
        height: 32px;
    }
    .lines :global(.buttons button) {
        flex: 1;
        min-width: 0;
        padding: 0;
    }
    .wide {
        flex: 1 1 90px;
        max-width: 122px;
    }

    /* every control keeps its name here, also in a small window */
    .commonTools :global(.control .label) {
        display: block;
    }
</style>
