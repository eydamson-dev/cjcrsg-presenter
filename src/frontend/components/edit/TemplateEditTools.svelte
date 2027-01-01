<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Item, ItemType } from "../../../types/Show"
    import { activeEdit, activePopup, activeProfile, dictionary, outputs, overlays, profiles, selected, styles, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { isPlayKeyHeld } from "../../utils/shortcutsHelper"
    import { clone } from "../helpers/array"
    import { getFirstActiveOutput } from "../helpers/output"
    import { getStyles } from "../helpers/style"
    import { getTemplateBackground } from "../helpers/templateBackground"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialColorInput from "../inputs/MaterialColorInput.svelte"
    import AddItems from "../present/AddItems.svelte"
    import BackgroundTools from "../present/BackgroundTools.svelte"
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
    import { setTemplateSettings } from "./templateSettings"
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

    // BACKGROUND

    $: templateSettings = type === "template" ? $templates[id]?.settings : undefined
    $: backgroundColor = templateSettings?.backgroundColor || ""

    function setColor(value: string) {
        if (!isLocked) setTemplateSettings(id, { backgroundColor: value })
    }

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

            <div slot="background" class="background" class:hasPicture={!!getTemplateBackground(templateSettings)}>
                <div class="colorField" class:isLocked>
                    <span class="label"><T id="edit.background_color" /></span>
                    <div class="field">
                        <!-- with no color the label is written in the field -->
                        <MaterialColorInput label={backgroundColor ? "edit.background_color" : "main.none"} value={backgroundColor} noLabel allowEmpty allowGradients disabled={isLocked} on:input={(e) => setColor(e.detail)} />
                        <span class="arrow"><Icon id="arrow_down" white /></span>
                    </div>
                </div>
                <div class="pictureTools">
                    <BackgroundTools templateId={id} layout="slides" disabled={isLocked} />
                </div>
            </div>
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

    /* the picture tools are high: more room for the template */
    :global(.templateTools:has(.backgroundContent) > .add) {
        display: none;
    }

    .background {
        position: relative;
        display: flex;
        align-items: flex-start;
    }
    .pictureTools {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-self: stretch;
        min-width: 0;
    }
    .colorField {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 3px;
        padding: 10px 0 10px 14px;
    }
    /* the message stays in the middle of the panel */
    .background:not(.hasPicture) .colorField {
        position: absolute;
        top: 0;
        left: 0;
        z-index: 1;
    }
    .background:not(.hasPicture) .pictureTools :global(.empty) {
        padding-inline: 140px;
    }
    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }
    .isLocked {
        opacity: 0.5;
    }

    .field {
        position: relative;
        width: 112px;
    }
    .field :global(.textfield) {
        height: 32px;
        min-height: 32px;
    }
    .field :global(.textfield label) {
        left: 38px;
        font-size: 0.9em;
    }
    .field :global(.color-display) {
        width: 24px;
        height: 18px;
        margin-left: 6px !important;
        border-color: var(--primary-lighter);
    }
    /* it would be cut off by the tools, which scroll */
    .field :global(.picker) {
        position: fixed;
        top: auto;
        left: auto !important;
        right: auto;
        transform: none !important;
    }
    .arrow {
        position: absolute;
        top: 50%;
        right: 4px;
        display: flex;
        transform: translateY(-50%);
        pointer-events: none;
    }
</style>
