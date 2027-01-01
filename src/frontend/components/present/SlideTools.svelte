<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item, Show } from "../../../types/Show"
    import { templates } from "../../stores"
    import { history } from "../helpers/history"
    import { getLayoutRef } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { editTemplate, openTemplateWindow, setSlideTemplate } from "./chooseTemplate"
    import { getColorTool, readColor, setColor, type ColorKey } from "./colorTools"
    import ColorTools from "./ColorTools.svelte"
    import ItemButtons from "./ItemButtons.svelte"
    import TemplateButton from "./TemplateButton.svelte"
    import { canChangeTemplate } from "./templateBackgrounds"
    import ToolRow from "./ToolRow.svelte"

    // the Slide tab of a presentation

    export let showId: string
    export let show: Show
    export let slideId: string
    /** the place in the arrangement */
    export let index: number
    export let items: Item[]
    export let chosen: number[]
    export let hasBackground = false
    export let disabled = false

    const dispatch = createEventDispatcher<{ pick: { index: number; add: boolean }; order: number[] }>()

    // TEMPLATE

    $: templateId = show.slides[slideId]?.settings?.template || ""

    function chooseTemplate() {
        // the slide that is open now, also if another one is opened meanwhile
        const id = slideId
        openTemplateWindow("presentation", templateId, (value) => !disabled && setSlideTemplate(showId, id, value))
    }

    // COLORS

    const TOOLS: ColorKey[] = ["brightness", "hue-rotate", "invert"]
    // these are in the Background tab now
    const OLDER: ColorKey[] = ["contrast", "saturate", "blur"]

    $: slideData = getLayoutRef(showId, show)[index]?.data || {}
    $: filter = slideData.filter || ""
    $: hasOlder = !!slideData["backdrop-filter"] || OLDER.some((key) => readColor(filter, key) !== getColorTool(key).normal)

    function slid(value: string) {
        if (value === filter) return
        history({ id: "SHOW_LAYOUT", newData: { key: "filter", data: value, indexes: [index] }, location: { page: "edit", override: `${showId}_${index}_slide_colors` } })
    }
    // the end of a drag has the same value as the last move, so another one is from "Reset"
    function reset(value: string) {
        if (value === filter) return
        history({ id: "SHOW_LAYOUT", newData: { key: "filter", data: value, indexes: [index] }, location: { page: "edit" } })
    }
    function resetOlder() {
        const kept = TOOLS.reduce((text, key) => setColor(text, key, readColor(filter, key)), "")
        history({ id: "SHOW_LAYOUT", newData: { keys: ["filter", "backdrop-filter"], data: [kept, ""], indexes: [index] }, location: { page: "edit" } })
    }
</script>

<ToolRow name="formats.template">
    <TemplateButton {templateId} {disabled} canEdit={!!$templates && canChangeTemplate(templateId)} on:choose={chooseTemplate} on:edit={() => editTemplate(templateId)} />
</ToolRow>

<ToolRow name="present.items">
    {#if items.length}
        <ItemButtons buttons={items.map((item, i) => ({ item, index: i }))} active={chosen} canArrange {disabled} on:pick={(e) => dispatch("pick", e.detail)} on:order={(e) => dispatch("order", e.detail)} />
        <span class="tip"><T id="present.click_to_select" /></span>
    {:else}
        <span class="tip"><T id="present.empty_slide" /></span>
    {/if}
</ToolRow>

<ColorTools {filter} tools={TOOLS} disabled={disabled || !hasBackground} on:input={(e) => slid(e.detail)} on:change={(e) => reset(e.detail)}>
    {#if !hasBackground}<span class="tip"><T id="present.no_slide_background" /></span>{/if}
    {#if hasOlder}
        <span class="tip"><T id="present.older_colors" /></span>
        <button type="button" class="link" {disabled} on:mousedown|preventDefault on:click={resetOlder}><T id="actions.reset" /></button>
    {/if}
</ColorTools>

<style>
    .tip {
        font-size: 0.82em;
        opacity: 0.8;
    }

    .link {
        font: inherit;
        font-size: 0.85em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .link:hover:not(:disabled) {
        text-decoration: underline;
    }
    .link:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
