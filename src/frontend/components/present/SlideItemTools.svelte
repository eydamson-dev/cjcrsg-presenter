<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Item, Show } from "../../../types/Show"
    import type { TabsObj } from "../../../types/Tabs"
    import { activeDrawerTab, activeEdit, copyPasteEdit, dictionary, drawer, outputs, selected, styles } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { addStyleString } from "../edit/scripts/textStyle"
    import { clone } from "../helpers/array"
    import { getResolution } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { getStyles } from "../helpers/style"
    import { getSelectedSlideIndexes } from "./backgroundTarget"
    import BackgroundTools from "./BackgroundTools.svelte"
    import { getOpenedStyle, type CommonChange } from "./commonTools"
    import CommonTools from "./CommonTools.svelte"
    import { showAsButtons } from "./editButtons"
    import { getOpenTool, keepOpened } from "./foldedTools"
    import { copyWholeStyle, deleteItems, duplicateItems, getLayerOrder, hasCopiedStyle, orderItems, pasteWholeStyle, resetWholeStyles, setItemStyles, type ItemAction } from "./itemActions"
    import OtherItemTools from "./OtherItemTools.svelte"
    import { getSelection, lineUp, type LineUpTo } from "./selectedItems"
    import { canChangeShow } from "./setBackground"
    import SeveralItems from "./SeveralItems.svelte"
    import { changeSlideBoxes } from "./slideActions"
    import SlideTools from "./SlideTools.svelte"
    import { isTextItem } from "./textStyles"
    import { backgroundTabOpen, tickedSlides } from "./tickedSlides"
    import ToolTabs from "./ToolTabs.svelte"

    // The tools of a presentation: the tab of the selected item, Slide, Background and Common. The slot has the text controls.

    export let showId: string
    export let show: Show
    export let slideId: string
    /** the place in the arrangement */
    export let index: number
    /** also when it continues from a slide before */
    export let hasBackground = false
    export let isLocked = false

    showAsButtons()

    // SELECTED ITEMS

    // copies, as the tools change them
    let items: Item[] = []
    $: items = clone(show.slides[slideId]?.items || [])
    $: chosen = $activeEdit.items.filter((i) => items[i])
    $: selection = getSelection(items, chosen)
    $: kindItems = selection.indexes.map((i) => items[i])
    $: item = kindItems.find(isTextItem) || kindItems[kindItems.length - 1]

    function pick({ index, add }: { index: number; add: boolean }) {
        // this was for the slides or files that were selected
        selected.set({ id: null, data: [] })
        const others = chosen.filter((i) => i !== index)
        // pressing the only one, or one more time while adding, lets it go
        const isLetGo = chosen.includes(index) && (add || !others.length)
        activeEdit.update((a) => ({ ...a, items: isLetGo ? others : add ? [...others, index] : [index] }))
    }

    // TABS

    let tabs: TabsObj = {}
    $: tabs = {
        ...(selection.tab ? { item: { name: translateText(selection.tab, $dictionary, [String(selection.indexes.length)]), icon: "item" } } : {}),
        slide: { name: "tools.slide", icon: "options" },
        background: { name: "preview.background", icon: "image" },
        common: { name: "present.common", icon: "item", disabled: !items.length }
    }

    let pressed = "item"
    // an empty slide has only these two. The pressed tab is back when there is an item again
    $: active = items.length || pressed === "background" ? pressed : "slide"

    $: mediaOpen = $activeDrawerTab === "media" && $drawer.height > 40
    let opened = false
    $: opened = keepOpened(mediaOpen, opened, active)
    $: openTool = getOpenTool(mediaOpen, opened, active)
    $: backgroundTabOpen.set(openTool === "background")
    onDestroy(() => backgroundTabOpen.set(false))

    function pressTab(id: string) {
        opened = keepOpened(mediaOpen, opened, active, id)
        pressed = id
    }

    // LINE UP

    // the places from before the first press, until something else is selected
    let placesBefore: { key: string; styles: { [index: number]: string } } | null = null
    $: selectionKey = JSON.stringify([showId, slideId, chosen, items.length])
    $: if (placesBefore && placesBefore.key !== selectionKey) placesBefore = null

    function lineUpItems(to: LineUpTo) {
        const { indexes } = selection
        const before = indexes.map((i) => items[i].style || "")
        const after = lineUp(before, to, getResolution(null, { $outputs, $styles }))
        if (after.every((style, i) => style === before[i])) return

        placesBefore = placesBefore || { key: selectionKey, styles: Object.fromEntries(indexes.map((id, i) => [id, before[i]])) }
        setItemStyles(showId, slideId, Object.fromEntries(indexes.map((id, i) => [id, after[i]])))
    }

    function resetLineUp() {
        if (!placesBefore) return
        const placed = Object.entries(placesBefore.styles).map(([i, before]) => {
            const { left, top } = getStyles(before)
            return [i, addStyleString(addStyleString(items[Number(i)].style, ["left", left ?? null]), ["top", top ?? null])]
        })
        placesBefore = null
        setItemStyles(showId, slideId, Object.fromEntries(placed))
    }

    // COMMON

    // how it was when the tab was opened, for Size and Reset
    let openedSlides: Show["slides"] | undefined
    let openedKey = ""
    $: commonKey = openTool === "common" ? JSON.stringify([slideId, items.map(({ type }) => type)]) : ""
    $: if (commonKey !== openedKey) rememberSlides(commonKey)
    function rememberSlides(key: string) {
        openedKey = key
        openedSlides = key ? clone(show.slides) : undefined
    }

    $: firstIndex = selection.indexes[0] ?? -1
    const changeBox = (change: CommonChange) => changeSlideBoxes(showId, slideId, selection.indexes, change, openedSlides)

    // everything on the slide should not be gone by one press
    $: canArrange = chosen.length > 0 || items.length === 1

    function itemAction(action: ItemAction) {
        const { indexes } = selection
        // typed words are stored first
        ;(document.activeElement as HTMLElement | null)?.blur?.()

        if (action === "copyStyle") {
            copyWholeStyle(kindItems)
            newToast("actions.copied")
        } else if (action === "pasteStyle") pasteWholeStyle(showId, slideId, indexes)
        else if (action === "pasteToAll") pasteWholeStyle(showId, slideId, chosen, true)
        else if (action === "resetStyle") resetWholeStyles(showId, slideId, indexes)
        else {
            if (action === "duplicate") duplicateItems(showId, slideId, indexes)
            else if (action === "delete") deleteItems(showId, slideId, indexes)
            else orderItems(showId, slideId, getLayerOrder(items.length, indexes, action))
            // the items have other places in the list now
            openedKey = ""
        }
    }

    // BACKGROUND

    $: isScripture = show.reference?.type === "scripture"
    // the ticked slides and the open one. Scripture always gets the same on all of it
    let backgroundIndexes: number[] | "all" = []
    $: if (openTool === "background") backgroundIndexes = isScripture ? "all" : [$tickedSlides, $activeEdit, show] && getSelectedSlideIndexes(showId)
</script>

<!-- "editTools" keeps the text and items selected -->
<div class="slideItemTools editTools" inert={isLocked || undefined}>
    <ToolTabs {tabs} active={openTool} on:press={(e) => pressTab(e.detail)} />

    {#if openTool === "item" && item}
        {#if selection.kind}
            <div class:isLocked>
                {#if isTextItem(item)}<slot />{/if}
                <OtherItemTools {items} {item} customLocalFonts={show.settings?.customFonts || []} isBelow={isTextItem(item)} />
            </div>
        {:else}
            <div class="scrollContent" class:isLocked style="--drawer: {$drawer.height}px;">
                <SeveralItems {items} indexes={selection.indexes} canLineUp={chosen.length > 1} canReset={!!placesBefore} on:pick={(e) => pick(e.detail)} on:lineUp={(e) => lineUpItems(e.detail)} on:reset={resetLineUp} />
            </div>
        {/if}
    {:else if openTool === "slide"}
        <div class="scrollContent" class:isLocked style="--drawer: {$drawer.height}px;">
            <SlideTools {showId} {show} {slideId} {index} {items} {chosen} {hasBackground} disabled={isLocked} on:pick={(e) => pick(e.detail)} on:order={(e) => orderItems(showId, slideId, e.detail)} />
        </div>
    {:else if openTool === "background"}
        <!-- the controls in it are faded on their own -->
        <div class="scrollContent backgroundContent" style="--drawer: {$drawer.height}px;">
            <BackgroundTools {showId} layout="slides" indexes={backgroundIndexes} openIndex={index} {isScripture} disabled={isLocked || !canChangeShow(show)}>
                <p class="for" slot="for">
                    {#if isScripture}
                        <T id="present.for_scripture" />
                    {:else if backgroundIndexes.length > 1}
                        {translateText("present.for_slides", $dictionary, [backgroundIndexes.length.toString()])}
                    {:else}
                        <T id="present.for_slide" />
                    {/if}
                </p>
            </BackgroundTools>
        </div>
    {:else if openTool === "common"}
        <div class="scrollContent" class:isLocked style="--drawer: {$drawer.height}px;">
            <CommonTools style={items[firstIndex]?.style} opened={getOpenedStyle(openedSlides, slideId, firstIndex)} kind="slide" isText={selection.kind === "text"} disabled={isLocked || !items.length} {canArrange} canLayer={selection.indexes.length < items.length} hasCopied={hasCopiedStyle($copyPasteEdit, kindItems)} on:change={(e) => changeBox(e.detail)} on:action={(e) => itemAction(e.detail)} />
        </div>
    {/if}
</div>

<style>
    /* it scrolls, so the slide above the other slides stays in view */
    .scrollContent {
        display: flex;
        flex-direction: column;
        max-height: max(90px, calc(100vh - var(--drawer) - 390px));
        overflow: hidden auto;
    }
    .scrollContent > :global(*) {
        flex-shrink: 0;
    }
    /* there is more room, see "SlidesEditor" and "SlidePicker" */
    .scrollContent.backgroundContent {
        max-height: max(90px, calc(100vh - var(--drawer) - 270px));
    }
    :global(.tools:has(.scrollContent) ~ .editor) {
        min-height: 132px !important;
    }

    .isLocked {
        opacity: 0.5;
    }

    .for {
        white-space: normal;
        font-size: 0.85em;
    }
</style>
