<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import type { ItemType } from "../../../types/Show"
    import { activeEdit, activePopup, activeShow, cachedShowsData, categories, cloudUsers, drawer, outputs, refreshEditSlide, resized, selected, showsCache, styles, templates } from "../../stores"
    import { isActiveShowInUseByCloudUser } from "../../utils/cloudSync"
    import { getAccess } from "../../utils/profile"
    import { isPlayKeyHeld } from "../../utils/shortcutsHelper"
    import SlideEditor from "../edit/editors/SlideEditor.svelte"
    import { addItem } from "../edit/scripts/itemHelpers"
    import { addStyleString } from "../edit/scripts/textStyle"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { allOutputsHasStyleTemplate, getFirstActiveOutput } from "../helpers/output"
    import { getCachedShow, getLayoutRef, isSlideLocked } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { getStyles } from "../helpers/style"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { toggleShowLock } from "../show/showOptions"
    import Reference from "../slide/Reference.svelte"
    import Center from "../system/Center.svelte"
    import AddOther from "./AddOther.svelte"
    import ItemHeader from "./ItemHeader.svelte"
    import { changeSlideItems } from "./itemActions"
    import { changeSlideText } from "./slideActions"
    import { getBackgroundMedia, getSlideBackground, type SlideBackground } from "./slideBackground"
    import SlideItemTools from "./SlideItemTools.svelte"
    import SlidePicker from "./SlidePicker.svelte"
    import PictureButton from "./PictureButton.svelte"
    import { storeShow } from "./storeShow"
    import TextControls from "./TextControls.svelte"
    import { isTextItem, readTextStyles, type TextChange } from "./textStyles"
    import { trackTextSelection } from "./textSelection"
    import { autoSizeChange, changeItemWithTool } from "./textTools"

    /** a new editor is created for each show */
    export let showId: string

    $: currentShow = $showsCache[showId]
    $: layoutId = currentShow?.settings?.activeLayout || ""
    $: layoutSlides = currentShow ? getCachedShow(showId, layoutId, $cachedShowsData)?.layout || [] : []
    $: refs = currentShow ? getLayoutRef(showId, currentShow) : []

    // THE SLIDE TO EDIT

    $: index = getEditIndex($activeEdit, refs.length)
    $: ref = refs[index]
    $: slide = ref ? currentShow?.slides?.[ref.id] : undefined

    // returned instead of read from the store afterwards, as Svelte doesn't run "index" again when the store is set here
    function getEditIndex(edit: typeof $activeEdit, count: number) {
        const isThisShow = !edit.id && (edit.type || "show") === "show" && edit.showId === showId
        const current = isThisShow ? (edit.slide ?? 0) : 0
        const newIndex = count ? Math.max(0, Math.min(count - 1, current)) : null
        if (!isThisShow || edit.slide !== newIndex) activeEdit.set({ type: "show", slide: newIndex, items: [], showId })

        return newIndex ?? -1
    }

    $: if ($refreshEditSlide) setTimeout(() => refreshEditSlide.set(false), 100)

    const profile = getAccess("shows")
    $: isReadOnly = profile.global === "read" || profile[currentShow?.category || ""] === "read"
    $: isShowLocked = isReadOnly || !!currentShow?.locked
    $: isLocked = isShowLocked || (!!ref && isSlideLocked(showId, ref.id, $showsCache))

    function addSlide() {
        if (!isShowLocked) history({ id: "SLIDES", newData: { onlyText: true } })
    }

    function unlock() {
        if (currentShow?.locked) return toggleShowLock(showId)

        // a slide is locked together with the rest of its part
        const slides = clone(currentShow.slides)
        ;[ref.id, ref.parent?.id || ""].forEach((id) => slides[id] && delete slides[id].locked)
        storeShow(showId, { slides })
    }

    // TEXT

    $: items = slide?.items || []
    $: textItems = items.map((_, i) => i).filter((i) => isTextItem(items[i]))
    const selection = trackTextSelection(".editArea.embedded")
    onDestroy(() => selection.stop())

    // an item that was selected can be gone, like after an undo
    $: if (slide && $activeEdit.items.some((i) => !items[i])) setTimeout(deselectMissing)
    const deselectMissing = () => activeEdit.update((a) => ({ ...a, items: a.items.filter((i) => items[i]) }))

    // change all of the text when nothing is selected
    $: targets = $activeEdit.items.length ? textItems.filter((i) => $activeEdit.items.includes(i)) : textItems
    $: textStyles = readTextStyles(items[targets[0]], $selection)

    function changeText(change: TextChange) {
        if (isLocked || !ref) return

        const { id } = ref
        selection.keep(() => changeSlideText({ type: "show", showId, slideId: id }, targets, change, targets.length === 1 ? $selection : null))
    }

    function changeAutoSize(value: string) {
        if (isLocked || !ref) return

        const { id } = ref
        selection.keep(() =>
            changeSlideItems({ type: "show", showId, slideId: id }, targets, (old) => {
                const item = changeItemWithTool(old, autoSizeChange(value))
                // it's measured again
                delete item.autoFontSize
                return item
            })
        )
    }

    // the category or the output can decide what the text looks like
    $: isScripture = currentShow?.reference?.type === "scripture"
    $: overriddenBy = $templates[$categories[currentShow?.category || ""]?.template || ""] ? "tips.category_template" : [$outputs, $styles] && allOutputsHasStyleTemplate(isScripture) ? "tips.style_template_active" : ""

    // move the selected items with the arrow keys
    function keydown(e: KeyboardEvent) {
        if (!e.key.startsWith("Arrow") || !$activeEdit.items.length || isLocked || !slide) return
        if (isPlayKeyHeld(e, $activePopup)) return
        if ((e.target as HTMLElement | null)?.closest?.(".edit, input, textarea, .popup, .drawer, .toolWindow")) return
        e.preventDefault()

        const key = e.key === "ArrowLeft" || e.key === "ArrowRight" ? "left" : "top"
        const distance = (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) * (e.ctrlKey || e.metaKey ? 10 : 1)

        const slides = clone(currentShow.slides)
        $activeEdit.items.forEach((i) => {
            const item = slides[ref.id].items[i]
            if (item) item.style = addStyleString(item.style, [key, `${Number(getStyles(item.style, true)[key] || 0) + distance}px`])
        })
        storeShow(showId, { slides }, `slide_move_${ref.id}_${$activeEdit.items.join()}`)
    }

    // ADD

    async function add(type: ItemType, options: object = {}) {
        if (isLocked) return
        await ensureSlide()
        addItem(type, null, options)
    }

    // the window adds the icon to the open slide
    async function chooseIcon() {
        if (isLocked) return
        await ensureSlide()
        selected.set({ id: "slide_icon", data: [{ ...$activeEdit }] })
        activePopup.set("icon")
    }

    async function ensureSlide() {
        if (refs.length) return
        addSlide()
        await tick()
        // the new slide is opened a bit later
        await new Promise((resolve) => setTimeout(resolve, 50))
    }

    let editorElem: HTMLElement
    const editorHeight = () => editorElem.offsetHeight

    // BACKGROUND

    $: background = getBackgroundMedia(currentShow, layoutSlides, index)?.media
    $: styleColor = $styles[getFirstActiveOutput($outputs)?.style || ""]?.background || ""
    $: slideColor = slide?.settings?.color || styleColor

    let slideBackground: SlideBackground = { type: "color", color: "#000000" }
    $: backgroundKey = JSON.stringify([background?.path || background?.id, slideColor])
    $: if (backgroundKey) loadBackground(backgroundKey)
    async function loadBackground(key: string) {
        const newBackground = await getSlideBackground(currentShow, layoutSlides, index, styleColor)
        if (key === backgroundKey) slideBackground = newBackground
    }

    let hideCloudConflict = false
    $: hasCloudConflict = !hideCloudConflict && isActiveShowInUseByCloudUser({ $activeShow, $cloudUsers })

    const BUTTON = "padding: 7px 12px;"
</script>

<svelte:window on:keydown={keydown} />

<ItemHeader {showId} isSong={false} disabled={isShowLocked} />

{#if currentShow?.reference}
    <div class="reference"><Reference {showId} show={currentShow} /></div>
{/if}

<!-- "editTools" keeps the text and items selected -->
<div class="tools editTools" class:low={$drawer.height > 40}>
    <div class="add">
        <MaterialButton variant="outlined" icon="text" style={BUTTON} disabled={isLocked} on:click={() => add("text")}><T id="present.add_text" /></MaterialButton>
        <PictureButton disabled={isLocked} on:picked={(e) => add("media", { src: e.detail })}><T id="present.add_picture" /></PictureButton>
        <MaterialButton variant="outlined" icon="clock" style={BUTTON} disabled={isLocked} on:click={() => add("timer")}><T id="present.add_timer" /></MaterialButton>
        <AddOther disabled={isLocked} on:add={(e) => add(e.detail.type, e.detail.options)} on:icon={chooseIcon} />
    </div>

    {#if slide}
        <SlideItemTools {showId} show={currentShow} slideId={ref.id} {index} hasBackground={!!background} {isLocked}>
            <TextControls styles={textStyles} background={slideBackground} showFonts={currentShow?.settings?.customFonts || []} disabled={isLocked || !targets.length} autoSize={items[targets[0]]?.textFit || "none"} on:autoSize={(e) => changeAutoSize(e.detail)} on:change={(e) => changeText(e.detail)} />
        </SlideItemTools>
    {:else}
        <div class="space" />
    {/if}

    {#if overriddenBy && slide}
        <p class="note"><T id={overriddenBy} /></p>
    {/if}
</div>

{#if isLocked && slide}
    <div class="locked">
        <span><T id={isReadOnly ? "profile.locked" : "show.locked"} /></span>
        {#if !isReadOnly}<button type="button" on:click={unlock}><T id="preview.unlock" /></button>{/if}
    </div>
{/if}

<div class="editor" class:sized={$resized.slidesPanel} bind:this={editorElem}>
    {#key $refreshEditSlide}
        {#if slide}
            <SlideEditor embedded />
            {#if !items.length && !isLocked}
                <div class="start">
                    <p><T id="present.empty_slide" /></p>
                    <MaterialButton variant="contained" icon="text" style="padding: 9px 18px;" on:click={() => add("text")}><T id="present.add_text" /></MaterialButton>
                </div>
            {/if}
        {:else}
            <Center faded><T id="empty.slides" /></Center>
        {/if}
    {/key}

    {#if hasCloudConflict}
        <div class="conflict">
            <p><T id="present.used_elsewhere" /></p>
            <MaterialButton variant="outlined" icon="check" on:click={() => (hideCloudConflict = true)}><T id="present.edit_anyway" /></MaterialButton>
        </div>
    {/if}
</div>

{#if currentShow}
    <SlidePicker {showId} show={currentShow} {layoutSlides} disabled={isShowLocked} add={addSlide} {editorHeight} />
{/if}

<style>
    .tools {
        position: relative;
        z-index: 10;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .add {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 9px 14px 2px;
    }

    @media screen and (max-width: 1150px) {
        .add {
            gap: 4px;
        }
        .add > :global(button),
        .add > :global(.addOther button) {
            padding-inline: 5px !important;
            font-size: 0.78em;
        }
        .add > :global(button svg),
        .add > :global(.addOther button svg) {
            display: none;
        }
    }

    /* the Background tab needs the room, when there is little of it */
    :global(.tools.low:has(.backgroundContent) > .add) {
        display: none;
    }
    @media screen and (max-height: 800px) {
        :global(.tools:has(.backgroundContent) > .add) {
            display: none;
        }
    }

    .reference {
        display: flex;
        flex-shrink: 0;
        padding: 4px 8px;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    /* it pushes the text away */
    .reference :global(.divider) {
        display: none;
    }

    .note {
        padding: 0 14px 8px;
        white-space: normal;
        font-size: 0.8em;
        opacity: 0.8;
    }

    .locked {
        display: flex;
        gap: 12px;
        padding: 8px 14px 0;
        font-size: 0.85em;
    }
    .locked button {
        font: inherit;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .locked button:hover {
        text-decoration: underline;
    }

    .editor {
        position: relative;
        flex: 1;
        min-height: 90px;
        padding: 12px 14px;
        overflow: hidden;
    }

    /* the slides under it stay in view, with their tick boxes */
    @media screen and (max-height: 700px) {
        .editor {
            min-height: 60px;
            padding-block: 5px;
        }
    }

    /* a chosen height of the slides panel leaves this much */
    .editor.sized {
        min-height: 144px;
    }

    .space {
        height: 9px;
    }

    .start {
        position: absolute;
        inset: 0;
        z-index: 5;

        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;

        color: white;
        text-shadow: 0 1px 3px black;
        pointer-events: none;
    }
    .start :global(button) {
        text-shadow: none;
        pointer-events: auto;
    }

    .conflict {
        position: absolute;
        inset: 0;
        z-index: 100;

        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        background-color: rgb(0 0 0 / 0.75);
        color: white;
    }
</style>
