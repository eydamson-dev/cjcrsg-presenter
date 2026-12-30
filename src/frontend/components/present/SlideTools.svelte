<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item, Show } from "../../../types/Show"
    import { activePopup, activeShow, popupData, templates } from "../../stores"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import { getLayoutRef } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { getColorTool, readColor, setColor, type ColorKey } from "./colorTools"
    import ColorTools from "./ColorTools.svelte"
    import ItemButtons from "./ItemButtons.svelte"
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

    $: settings = show.slides[slideId]?.settings || {}
    $: template = settings.template || ""

    function setTemplate(value: string) {
        if (disabled || template === (value || "")) return
        history({ id: "slideStyle", oldData: { style: clone(settings) }, newData: { style: { ...clone(settings), template: value } }, location: { page: "edit", show: $activeShow!, slide: slideId } })
    }

    function chooseTemplate() {
        popupData.set({ active: template, allowEmpty: true, trigger: setTemplate })
        activePopup.set("select_template")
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
    <button type="button" class="template" {disabled} on:mousedown|preventDefault on:click={chooseTemplate}>
        <span class="templateName">
            {#if template}{$templates[template]?.name || "—"}{:else}<T id="main.none" />{/if}
        </span>
        <Icon id="dropdown" size={0.8} white />
    </button>
    {#if template}
        <button type="button" class="link" {disabled} on:mousedown|preventDefault on:click={() => setTemplate("")}><T id="actions.remove" /></button>
    {/if}
</ToolRow>

<ToolRow name="present.items">
    {#if items.length}
        <ItemButtons {items} indexes={items.map((_, i) => i)} active={chosen} canArrange {disabled} on:pick={(e) => dispatch("pick", e.detail)} on:order={(e) => dispatch("order", e.detail)} />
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
    .template {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 190px;
        height: 32px;
        padding: 0 8px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    .template:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .templateName {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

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
    .template:disabled,
    .link:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
