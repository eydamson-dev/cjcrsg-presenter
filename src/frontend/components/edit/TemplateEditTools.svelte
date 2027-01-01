<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Item, ItemType } from "../../../types/Show"
    import { activeEdit, activePopup, activeProfile, dictionary, outputs, overlays, profiles, selected, styles, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { isPlayKeyHeld } from "../../utils/shortcutsHelper"
    import { clone } from "../helpers/array"
    import { getFirstActiveOutput } from "../helpers/output"
    import { getStyles } from "../helpers/style"
    import AddItems from "../present/AddItems.svelte"
    import { changeSlideItems } from "../present/itemActions"
    import { canChangeTarget, storeTargetItems, type ItemTarget } from "../present/itemTarget"
    import ItemTools from "../present/ItemTools.svelte"
    import { getSelection } from "../present/selectedItems"
    import { changeSlideText } from "../present/slideActions"
    import TextControls from "../present/TextControls.svelte"
    import { trackTextSelection } from "../present/textSelection"
    import { isTextItem, readTextStyles, type TextChange } from "../present/textStyles"
    import { autoSizeChange, changeItemWithTool } from "../present/textTools"
    import { addItem } from "./scripts/itemHelpers"
    import { addStyleString } from "./scripts/textStyle"
    import TemplateTab from "./tools/TemplateTab.svelte"

    // The tools above a template or overlay, the same as those of a presentation.

    $: type = $activeEdit.type === "template" ? ("template" as const) : ("overlay" as const)
    $: id = $activeEdit.id || ""
    $: target = { type, id } as ItemTarget
    $: current = (type === "template" ? $templates : $overlays)[id]
    $: items = (current?.items || []) as Item[]

    // also when the profile is changed
    $: isLocked = [current, $activeProfile, $profiles] && !canChangeTarget(target)

    // an item that was selected can be gone, like after an undo
    $: if (current && $activeEdit.items.some((i) => !items[i])) setTimeout(deselectMissing)
    const deselectMissing = () => activeEdit.update((a) => ({ ...a, items: a.items.filter((i) => items[i]) }))

    // a template for single items has no tab for its text
    $: chosen = $activeEdit.items.filter((i) => items[i])
    $: selection = getSelection(items, chosen)
    $: hideItemTab = type === "template" && $templates[id]?.settings?.mode === "item" && !!selection.kind && isTextItem(items[selection.indexes[0]])

    // TEXT

    const textSelection = trackTextSelection(".editArea")
    onDestroy(() => textSelection.stop())

    // change all of the text when nothing is selected
    $: textItems = items.map((_, i) => i).filter((i) => isTextItem(items[i]))
    $: targets = $activeEdit.items.length ? textItems.filter((i) => $activeEdit.items.includes(i)) : textItems
    $: textStyles = readTextStyles(items[targets[0]], $textSelection)

    $: color = current?.color || $styles[getFirstActiveOutput($outputs)?.style || ""]?.background || "#000000"

    function changeText(change: TextChange) {
        if (isLocked) return
        textSelection.keep(() => changeSlideText(target, targets, change, targets.length === 1 ? $textSelection : null))
    }

    function changeAutoSize(value: string) {
        if (isLocked) return
        textSelection.keep(() =>
            changeSlideItems(target, targets, (old) => {
                const item = changeItemWithTool(old, autoSizeChange(value))
                // it's measured again
                delete item.autoFontSize
                return item
            })
        )
    }

    // move the selected items with the arrow keys
    function keydown(e: KeyboardEvent) {
        if (!e.key.startsWith("Arrow") || !$activeEdit.items.length || isLocked) return
        if (isPlayKeyHeld(e, $activePopup)) return
        if ((e.target as HTMLElement | null)?.closest?.(".edit, input, textarea, select, .popup, .drawer, .toolWindow")) return
        e.preventDefault()

        const key = e.key === "ArrowLeft" || e.key === "ArrowRight" ? "left" : "top"
        const distance = (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) * (e.ctrlKey || e.metaKey ? 10 : 1)

        const moved = clone(items)
        $activeEdit.items.forEach((i) => {
            const item = moved[i]
            if (item) item.style = addStyleString(item.style, [key, `${Number(getStyles(item.style, true)[key] || 0) + distance}px`])
        })
        storeTargetItems(target, moved, `item_move_${$activeEdit.items.join()}`)
    }

    // ADD

    function add(itemType: ItemType, options: object = {}) {
        if (isLocked) return
        // a template shows where the words go
        const text = itemType === "text" && type === "template" ? translateText("example.text", $dictionary) : ""
        addItem(itemType, null, options, text)
    }

    function chooseIcon() {
        if (isLocked) return
        selected.set({ id: "slide_icon", data: [{ ...$activeEdit }] })
        activePopup.set("icon")
    }
</script>

<svelte:window on:keydown={keydown} />

{#if current}
    <!-- "editTools" keeps the text and items selected -->
    <div class="templateTools editTools">
        <AddItems disabled={isLocked} on:add={(e) => add(e.detail.type, e.detail.options)} on:icon={chooseIcon} />

        <ItemTools {target} {items} middle={translateText(type === "template" ? "formats.template" : "present.overlay", $dictionary)} hasBackgroundTab={type === "template"} {hideItemTab} {isLocked}>
            <TextControls styles={textStyles} background={{ type: "color", color }} disabled={isLocked || !targets.length} autoSize={items[targets[0]]?.textFit || "none"} on:autoSize={(e) => changeAutoSize(e.detail)} on:change={(e) => changeText(e.detail)} />

            <svelte:fragment slot="middle" let:chosen let:pick let:order>
                <TemplateTab templateId={type === "template" ? id : ""} {items} {chosen} disabled={isLocked} on:pick={(e) => pick(e.detail)} on:order={(e) => order(e.detail)} />
            </svelte:fragment>
        </ItemTools>
    </div>
{/if}

<style>
    .templateTools {
        position: relative;
        z-index: 10;
        flex-shrink: 0;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
</style>
