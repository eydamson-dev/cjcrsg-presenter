<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Item } from "../../../types/Show"
    import { activeEdit, outputs, overlays, styles, templates } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getFirstActiveOutput } from "../helpers/output"
    import { changeTextItem, isTextItem, readTextStyles, type TextChange } from "../present/textStyles"
    import TextControls from "../present/TextControls.svelte"
    import { trackTextSelection } from "../present/textSelection"

    // The same text controls as on the Present page, for the text of an overlay or template.

    $: type = $activeEdit.type === "template" ? ("template" as const) : ("overlay" as const)
    $: id = $activeEdit.id || ""
    $: current = (type === "template" ? $templates : $overlays)[id]
    $: items = (current?.items || []) as Item[]

    const selection = trackTextSelection(".editArea")
    onDestroy(() => selection.stop())

    // change all of the text when nothing is selected
    $: textItems = items.map((_, i) => i).filter((i) => isTextItem(items[i]))
    $: targets = $activeEdit.items.length ? textItems.filter((i) => $activeEdit.items.includes(i)) : textItems

    $: access = getAccess(type === "template" ? "templates" : "overlays")
    $: isReadOnly = access.global === "read" || access[current?.category || ""] === "read"

    $: color = current?.color || $styles[getFirstActiveOutput($outputs)?.style || ""]?.background || "#000000"

    function change(e: CustomEvent<TextChange>) {
        if (isReadOnly || !targets.length) return

        const newItems = clone(items)
        targets.forEach((i) => (newItems[i] = changeTextItem(newItems[i], e.detail, targets.length === 1 ? $selection : null)))

        const override = `${type}_text#${id}_${e.detail.key}_${targets.join()}`
        selection.keep(() => history({ id: "UPDATE", newData: { key: "items", data: newItems }, oldData: { id }, location: { page: "edit", id: `${type}_items`, override } }))
    }
</script>

{#if textItems.length}
    <!-- "editTools" keeps the text and items selected -->
    <div class="textBar editTools">
        <TextControls styles={readTextStyles(items[targets[0]], $selection)} background={{ type: "color", color }} disabled={isReadOnly || !targets.length} on:change={change} />
    </div>
{/if}

<style>
    .textBar {
        position: relative;
        z-index: 10;
        flex-shrink: 0;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
</style>
