<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item } from "../../../types/Show"
    import { getItemStyleAtPos, getLastLineAlign } from "../edit/scripts/textStyle"
    import EditValues from "../edit/tools/EditValues.svelte"
    import { itemBoxes, setBoxInputValue } from "../edit/values/boxes"
    import { clone } from "../helpers/array"
    import { getStyles } from "../helpers/style"
    import { getDefaultStyle, showAsButtons } from "./editButtons"
    import type { ToolChange } from "./textTools"

    // The edit tools for all the text in a song.

    /** the text that the values are shown from */
    export let item: Item
    export let disabled = false
    /** for text that is no list, like scripture */
    export let noList = false

    const dispatch = createEventDispatcher<{ change: { change: ToolChange; defaultStyle: string } }>()
    showAsButtons()

    // these belong to one text box: they would overwrite what is different on the other slides
    const { CSS: _css, special: _special, ...sections } = clone(itemBoxes.text!).sections
    if (noList) delete sections.list

    $: setBoxInputValue(sections, "lines", "specialStyle.lineRadius", "hidden", !item.specialStyle?.lineRadius && !item.specialStyle?.lineBg)

    $: styles = getStyles(getItemStyleAtPos(item.lines || [], null), true)
    $: customValues = { "text-align": getStyles(getLastLineAlign(item, null))["text-align"] || "center" }

    function changed(e: CustomEvent) {
        const change: ToolChange = e.detail
        dispatch("change", {
            change,
            defaultStyle: getDefaultStyle(
                Object.values(sections).find((section) => section.inputs.flat().some((input) => input.key === change.key && input.valueIndex !== undefined)),
                change.key || ""
            )
        })
    }
</script>

<div class="songTools" class:disabled inert={disabled || undefined}>
    <EditValues {sections} {item} {styles} {customValues} type="text" on:change={changed} />
</div>

<style>
    .songTools {
        position: relative;
        padding: 0 14px 9px;
    }
    .songTools.disabled {
        opacity: 0.5;
    }
</style>
