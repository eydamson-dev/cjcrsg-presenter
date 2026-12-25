<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte"
    import { activeEdit, activeShow, cachedShowsData, categories, cloudUsers, outputs, refreshEditSlide, showsCache, styles, templates } from "../../stores"
    import { isActiveShowInUseByCloudUser } from "../../utils/cloudSync"
    import { getAccess } from "../../utils/profile"
    import SlideEditor from "../edit/editors/SlideEditor.svelte"
    import { addItem } from "../edit/scripts/itemHelpers"
    import { addStyleString, getSavedRange, getSelectionRange, isSelectionBackward, restoreSelection } from "../edit/scripts/textStyle"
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
    import BackgroundRow from "./BackgroundRow.svelte"
    import ItemHeader from "./ItemHeader.svelte"
    import { changeSlideText, removeSlideBackground, setSlideBackground, setSlideColor } from "./slideActions"
    import { getBackgroundMedia, getSlideBackground, type SlideBackground } from "./slideBackground"
    import SlidePicker from "./SlidePicker.svelte"
    import PictureButton from "./PictureButton.svelte"
    import { storeShow } from "./storeShow"
    import TextControls from "./TextControls.svelte"
    import { isTextItem, readTextStyles, type TextChange, type TextSelection } from "./textStyles"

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
        if (!isShowLocked) history({ id: "SLIDES" })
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
    // change all of the text when nothing is selected
    $: targets = $activeEdit.items.length ? textItems.filter((i) => $activeEdit.items.includes(i)) : textItems
    $: textStyles = readTextStyles(items[targets[0]], selection)

    let selection: TextSelection = null
    $: if (!$activeEdit.items.length) setSelection(null)

    const highlights: Map<string, unknown> | undefined = typeof CSS === "undefined" ? undefined : (CSS as any).highlights
    const getTextElem = () => document.querySelector(".editArea.embedded")?.querySelectorAll(".editItem")?.[$activeEdit.items[0]]?.querySelector(".edit")

    function setSelection(newSelection: TextSelection) {
        selection = newSelection
        highlights?.delete("selection")
    }

    function selectionChanged() {
        const node = window.getSelection()?.anchorNode
        const elem = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement
        if (document.activeElement?.closest(".edit") && elem?.closest(".editArea.embedded .edit")) {
            setSelection(getSelectionRange())
            return
        }

        // keep it while typing in one of the controls, and show what is selected
        if (!selection || !document.activeElement?.closest(".editTools")) return
        const textElem = getTextElem()
        const range = textElem ? getSavedRange(textElem, selection)?.range : null
        if (range) highlights?.set("selection", new (window as any).Highlight(range))
    }

    onMount(() => document.addEventListener("selectionchange", selectionChanged))
    onDestroy(() => {
        document.removeEventListener("selectionchange", selectionChanged)
        highlights?.delete("selection")
    })

    function changeText(change: TextChange) {
        if (isLocked || !ref) return

        const savedSelection = clone(selection)
        const isBackward = isSelectionBackward(window.getSelection())
        changeSlideText(showId, ref.id, targets, change, targets.length === 1 ? selection : null)

        if (!savedSelection?.length) return
        // the text is drawn again
        requestAnimationFrame(() => {
            const textElem = getTextElem()
            if (!textElem) return
            selection = savedSelection
            restoreSelection(textElem, savedSelection, isBackward)
        })
    }

    // the category or the output can decide what the text looks like
    $: isScripture = currentShow?.reference?.type === "scripture"
    $: overriddenBy = $templates[$categories[currentShow?.category || ""]?.template || ""] ? "tips.category_template" : [$outputs, $styles] && allOutputsHasStyleTemplate(isScripture) ? "tips.style_template_active" : ""

    // move the selected items with the arrow keys
    function keydown(e: KeyboardEvent) {
        if (!e.key.startsWith("Arrow") || !$activeEdit.items.length || isLocked || !slide) return
        if ((e.target as HTMLElement | null)?.closest?.(".edit, input, textarea, .popup, .drawer")) return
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

    async function add(type: "text" | "timer" | "media", src = "") {
        if (isLocked) return
        if (!refs.length) {
            addSlide()
            await tick()
            // the new slide is opened a bit later
            await new Promise((resolve) => setTimeout(resolve, 50))
        }

        addItem(type, null, src ? { src } : {})
    }

    // BACKGROUND

    let backgroundOpened = false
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
<div class="tools editTools">
    <div class="add">
        <MaterialButton variant="outlined" icon="text" style={BUTTON} disabled={isLocked} on:click={() => add("text")}><T id="present.add_text" /></MaterialButton>
        <PictureButton disabled={isLocked} on:picked={(e) => add("media", e.detail)}><T id="present.add_picture" /></PictureButton>
        <MaterialButton variant="outlined" icon="clock" style={BUTTON} disabled={isLocked} on:click={() => add("timer")}><T id="present.add_timer" /></MaterialButton>
        <MaterialButton variant="outlined" icon="slide" isActive={backgroundOpened} style={BUTTON} disabled={isLocked || !slide} on:click={() => (backgroundOpened = !backgroundOpened)}><T id="present.background" /></MaterialButton>
    </div>

    {#if backgroundOpened && slide && !isLocked}
        <BackgroundRow path={background?.path || background?.id || ""} color={slideColor} on:picture={(e) => setSlideBackground(showId, ref, e.detail)} on:remove={() => removeSlideBackground(showId, refs, index)} on:color={(e) => setSlideColor(showId, ref.id, e.detail)} />
    {/if}

    <!-- an empty slide has no text to change -->
    {#if textItems.length}
        <TextControls styles={textStyles} background={slideBackground} showFonts={currentShow?.settings?.customFonts || []} disabled={isLocked || !targets.length} on:change={(e) => changeText(e.detail)} />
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

<div class="editor">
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
    <SlidePicker {showId} show={currentShow} {layoutSlides} disabled={isShowLocked} add={addSlide} />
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
        .add :global(button svg) {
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
