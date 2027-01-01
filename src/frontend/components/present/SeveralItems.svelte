<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item } from "../../../types/Show"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import ItemButtons from "./ItemButtons.svelte"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import type { LineUpTo } from "./selectedItems"
    import ToolRow from "./ToolRow.svelte"

    // the first tab when the items are of different kinds

    export let items: Item[]
    export let indexes: number[]
    /** only for items that are really selected */
    export let canLineUp = false
    export let canReset = false
    export let disabled = false

    const dispatch = createEventDispatcher<{ pick: { index: number; add: boolean }; lineUp: LineUpTo; reset: void }>()

    $: buttons = indexes.map((index) => ({ item: items[index], index }))

    $: across = [
        { value: "left", text: translateText("screen.left", $dictionary) },
        { value: "center", text: translateText("present.center", $dictionary) },
        { value: "right", text: translateText("screen.right", $dictionary) }
    ]
    $: down = [
        { value: "top", text: translateText("screen.top", $dictionary) },
        { value: "middle", text: translateText("present.middle", $dictionary) },
        { value: "bottom", text: translateText("screen.bottom", $dictionary) }
    ]
    const press = (to: string | number) => dispatch("lineUp", to as LineUpTo)
</script>

<div class="severalItems">
    <ToolRow name="present.selected">
        <ItemButtons {buttons} {disabled} on:pick={(e) => dispatch("pick", { index: e.detail.index, add: false })} />
        <span class="tip"><T id="present.click_for_tools" /></span>
    </ToolRow>

    {#if canLineUp}
        <ToolRow name="present.line_up">
            <SegmentedButtons options={across} {disabled} on:select={(e) => press(e.detail)} />
            <SegmentedButtons options={down} {disabled} on:select={(e) => press(e.detail)} />
            <button type="button" class="reset" disabled={disabled || !canReset} on:mousedown|preventDefault on:click={() => dispatch("reset")}><T id="actions.reset" /></button>
        </ToolRow>
    {/if}
</div>

<style>
    /* the row has the name */
    .severalItems :global(.control .label) {
        display: none;
    }
    .severalItems :global(.buttons button) {
        padding: 0 11px;
    }

    .tip {
        font-size: 0.82em;
        opacity: 0.8;
    }

    .reset {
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
    .reset:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
