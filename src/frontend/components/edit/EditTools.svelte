<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Item, ItemType, Line, Slide } from "../../../types/Show"
    import type { TabsObj } from "../../../types/Tabs"
    import { activeDrawerTab, activeEdit, activeShow, copyPasteEdit, dictionary, drawer, overlays, selected, showsCache, storedEditMenuState, templates } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getLayoutRef, isSlideLocked } from "../helpers/show"
    import { translateText } from "../../utils/language"
    import BackgroundTools from "../present/BackgroundTools.svelte"
    import { backgroundTabOpen } from "../present/tickedSlides"
    import { getSelectedSlideIndexes } from "../present/backgroundTarget"
    import { _show } from "../helpers/shows"
    import { getStyles } from "../helpers/style"
    import FloatingInputs from "../input/FloatingInputs.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Tabs from "../main/Tabs.svelte"
    import { showAsButtons } from "../present/editButtons"
    import { getOpenTool, keepOpened } from "../present/foldedTools"
    import SlideTools from "../present/SlideTools.svelte"
    import { canChangeShow } from "../present/setBackground"
    import { isTextItem } from "../present/textStyles"
    import { tickedSlides } from "../present/tickedSlides"
    import ToolTabs from "../present/ToolTabs.svelte"
    import Center from "../system/Center.svelte"
    import { getBoxStyle, getFilterStyle, getItemStyle, getSlideStyle, setBoxStyle, setFilterStyle, setItemStyle, setSlideStyle } from "./scripts/itemClipboard"
    import { DEFAULT_ITEM_STYLE } from "./scripts/itemHelpers"
    import { addStyleString } from "./scripts/textStyle"
    import BoxStyle from "./tools/BoxStyle.svelte"
    import ItemStyle from "./tools/ItemStyle.svelte"
    import OverlayStyle from "./tools/OverlayStyle.svelte"
    import SlideFilters from "./tools/SlideFilters.svelte"
    import SlideStyle from "./tools/SlideStyle.svelte"
    import TemplateStyle from "./tools/TemplateStyle.svelte"
    import { itemBoxes } from "./values/boxes"

    /** inside of the center editor of the Present page, with the text controls in the slot */
    export let embedded = false
    if (embedded) showAsButtons()

    let tabs: TabsObj = {
        text: { name: "items.text", icon: "text" },
        item: { name: "tools.item", icon: "item" },
        slide: { name: "tools.slide", icon: "options", overflow: true },
        filters: { name: "edit.filters", icon: "filter", overflow: true }
    }
    if (embedded) tabs.background = { name: "preview.background", icon: "image" }
    let active: string = Object.keys(tabs)[0]

    $: mediaOpen = embedded && $activeDrawerTab === "media" && $drawer.height > 40
    let opened = false
    $: opened = keepOpened(mediaOpen, opened, active)
    $: openTool = getOpenTool(mediaOpen, opened, active)
    $: if (embedded) backgroundTabOpen.set(openTool === "background")
    onDestroy(() => embedded && backgroundTabOpen.set(false))
    function pressTab(id: string) {
        opened = keepOpened(mediaOpen, opened, active, id)
        active = id
    }
    $: tabs.text.icon = item?.type && itemBoxes[item.type] ? itemBoxes[item.type]!.icon : "text"
    $: tabs.text.name = embedded && (item?.type || "text") === "text" ? "edit.text" : "items." + (item?.type || "text")

    $: activeId = $activeEdit.id || ""
    $: activeSlide = $activeEdit.slide ?? -1

    // is not template or overlay
    $: isShow = !activeId
    $: tabs.filters.remove = !isShow // TODO: set filters in template / overlay ? ( && $activeEdit.type !== "template")
    $: tabs.slide.remove = (!isShow && $activeEdit.type !== "template" && $activeEdit.type !== "overlay") || templateTextMode
    $: if ((tabs.slide.remove && active === "slide") || (tabs.filters.remove && active === "filters")) active = "text"

    $: templateTextMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "text"
    $: if (templateTextMode) {
        tabs.item.remove = true
        // tabs.slide.remove = true
    } else {
        tabs.item.remove = false
        // tabs.slide.remove = false
    }
    $: templateItemMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "item"
    $: if (templateItemMode) {
        if (active === "text") active = "item"
        tabs.text.remove = true
    } else {
        tabs.text.remove = false
    }

    $: showIsActive = $activeShow && ($activeShow.type === undefined || $activeShow.type === "show")
    $: editSlideSelected = $activeEdit.slide !== null && $activeEdit.slide !== undefined
    $: activeIsShow = $activeShow && ($activeShow.type || "show") === "show"

    let slides: Slide[] = []
    $: if (allSlideItems && (($activeEdit?.id && editSlideSelected) || showIsActive))
        slides = _show($activeEdit?.id || $activeShow?.id)
            .slides()
            .get()

    $: isEmpty = !allSlideItems?.length
    $: tabs.item.disabled = isEmpty
    let previousCount = 0
    $: if (isEmpty || activeId || activeSlide) {
        previousCount = 0
    }
    $: if (item !== undefined) itemChanged()
    function itemChanged() {
        if (item === null) {
            if (active === "text" || active === "item") active = "text"
            tabs.text.disabled = true
            return
        }

        let currentCount = allSlideItems.length
        if (previousCount === currentCount) return
        previousCount = currentCount

        tabs.text.disabled = false
    }

    $: ref = getLayoutRef("active", $showsCache)

    $: if (editSlideSelected && activeIsShow && ref.length <= activeSlide && ref.length > 0) activeEdit.set({ slide: 0, items: [], showId: $activeShow?.id })

    let allSlideItems: Item[] = []
    $: {
        if ($activeEdit.type === "overlay") allSlideItems = clone($overlays[activeId]?.items || [])
        else if ($activeEdit.type === "template") allSlideItems = clone($templates[activeId]?.items || [])
        else allSlideItems = editSlideSelected && activeIsShow && ref.length > activeSlide ? clone(_show().slides([ref[activeSlide]?.id]).get("items")[0] || []) : []
    }
    const getItemsByIndex = (array: number[]): Item[] => array.map((i) => allSlideItems[i])

    // select active items or all items
    $: items = $activeEdit.items.length ? getItemsByIndex([...$activeEdit.items].sort((a, b) => a - b)) : allSlideItems
    // select last item
    $: item = items?.length ? (embedded && items.find(isTextItem)) || items[items.length - 1] : null

    // COPY

    $: itemType = active === "text" ? item?.type || "text" : ""
    $: type = `${active}${itemType}`
    function copyStyle() {
        const styles = getItemsStyle()

        copyPasteEdit.update((a) => {
            a[type] = styles
            return a
        })

        console.log("COPIED STYLE", $copyPasteEdit)
    }

    function clearClipboard() {
        copyPasteEdit.update((a) => {
            delete a[type]
            return a
        })
    }

    function getItemsStyle(_updater: any = null) {
        if (!items?.length) return [getCurrentStyle()]
        return items.map((item) => getCurrentStyle(item))
    }

    function getCurrentStyle(item: Item | null = null) {
        if (active === "text" && item) return getBoxStyle(item)
        if (active === "item" && item) return getItemStyle(item)
        if (active === "slide") return getSlideStyle()
        if (active === "filters") return getFilterStyle()
        return null
    }

    // PASTE

    function pasteStyle(applyToAll = false, applyToFollowing = false) {
        let styles = $copyPasteEdit[type]
        if (!Array.isArray(styles)) return

        // get selected slide(s)
        let slides: any[] = []
        if ($activeEdit.type === "overlay") slides = [$overlays[activeId]]
        else if ($activeEdit.type === "template") slides = [$templates[activeId]]
        else {
            let activeSlides: string[] = []
            // all slides
            if (applyToAll) activeSlides = []
            // selected slides
            else if ($selected.id === "slide" && $selected.data.length) activeSlides = $selected.data.map(({ index }) => ref[index]?.id)
            // active slide
            else activeSlides = [ref[activeSlide]?.id]

            slides = _show().slides(activeSlides).get()
        }

        slides = clone(slides)

        setNewStyle()
        function setNewStyle() {
            if (active === "text") return setBoxStyle(styles, slides, itemType as ItemType)
            if (active === "item") return setItemStyle(styles, slides)
            if (active === "slide") return setSlideStyle(styles[0], slides)
            if (active === "filters") {
                let indexes: number[] = []
                if (applyToFollowing) indexes = ref.map((_, i) => i).filter((a) => a >= activeSlide)
                else if (applyToAll) indexes = ref.map((_, i) => i)
                else indexes = [activeSlide]

                return setFilterStyle(styles[0], indexes)
            }
        }
    }

    // RESET

    function reset() {
        if (!isShow) {
            if (active === "item") {
                history({
                    id: "UPDATE",
                    oldData: { id: $activeEdit.id },
                    newData: { key: "items", subkey: "style", data: DEFAULT_ITEM_STYLE, indexes: $activeEdit.items },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            if (active === "slide") {
                if ($activeEdit.type !== "template") return

                let id = $activeEdit?.id || ""
                history({ id: "UPDATE", newData: { key: "settings", data: {} }, oldData: { id }, location: { page: "edit", id: "template_settings", override: id } })
                return
            }

            if (active !== "text") return

            if ($activeEdit.type === "overlay") overlays.update(updateItemValues)
            else if ($activeEdit.type === "template") templates.update(updateItemValues)

            function updateItemValues(a: any) {
                if (!a[$activeEdit.id!]?.items) return

                $activeEdit.items.forEach((i: number) => {
                    if (!a[$activeEdit.id!].items[i]?.lines) return

                    delete a[$activeEdit.id!].items[i].autoFontSize

                    a[$activeEdit.id!].items[i].lines.forEach((line: Line) => {
                        line.text?.forEach((text) => {
                            text.style = ""
                        })
                    })
                })

                a[$activeEdit.id!].modified = Date.now()
                return a
            }

            return
        }

        let ref = getLayoutRef()
        let slideId = ref[activeSlide]?.id
        if (!slideId) return

        storedEditMenuState.set({})

        if (active === "item") {
            history({
                id: "setStyle",
                newData: { style: { key: "style", values: [DEFAULT_ITEM_STYLE] } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: $activeEdit.items }
            })
            return
        }

        if (active === "filters") {
            let indexes = [activeSlide]
            if (typeof indexes[0] !== "number") return

            history({ id: "SHOW_LAYOUT", newData: { key: "filterEnabled", data: undefined, indexes } }) // pre 1.4.4
            history({ id: "SHOW_LAYOUT", newData: { key: "filter", data: undefined, indexes } }) // pre 1.5.0
            history({ id: "SHOW_LAYOUT", newData: { key: "backdrop-filter", data: undefined, indexes } })
            return
        }

        if (active === "slide") {
            history({
                id: "slideStyle",
                oldData: { style: _show().slides([slideId]).get("settings")[0] },
                newData: { style: {} },
                location: { page: "edit", show: $activeShow!, slide: slideId }
            })
            return
        }

        if (active !== "text") return

        // the values are in the same order as the items
        const itemIndexes = embedded && !$activeEdit.items.length && isTextItem(item!) ? allSlideItems.map((_, i) => i).filter((i) => isTextItem(allSlideItems[i])) : $activeEdit.items

        // one step to undo: the items are replaced with all of their reset values at once
        if (embedded) {
            const indexes: number[] = itemIndexes.length ? itemIndexes : allSlideItems.map((_, i) => i)
            const resetKeys = item?.[item.type || ""] ? [item.type!] : ["textFit", "specialStyle", "scrolling"]
            const values = indexes.map((i) => {
                const newItem: any = clone(allSlideItems[i])
                newItem.lines?.forEach((line: Line) => line.text?.forEach((text) => (text.style = "")))
                resetKeys.forEach((key) => delete newItem[key])
                delete newItem.autoFontSize
                return newItem
            })
            history({ id: "setItems", newData: { style: { values } }, location: { page: "edit", show: $activeShow!, slide: slideId, items: indexes } })
            return
        }

        let values: any = []
        items.forEach((item) => {
            if (item.lines) {
                let text = item.lines.map((a) => {
                    return (a.text || []).map((a) => {
                        a.style = ""
                        return a
                    })
                })
                values.push(text)
            }
        })

        // let selectedItems = $activeEdit.items.length ? $activeEdit.items : Object.keys(allSlideItems)
        if (values.length) {
            history({
                id: "textStyle",
                newData: { style: { key: "text", values } },
                location: {
                    page: "edit",
                    show: $activeShow!,
                    slide: slideId,
                    items: itemIndexes
                }
            })
        }

        let deleteKeys = ["textFit", "specialStyle", "scrolling"]
        // reset timer/icon/media/mirror etc. style
        if (item && item[item.type || ""]) deleteKeys = [item.type!]

        deleteKeys.forEach((key) => {
            history({
                id: "setItems",
                newData: { style: { key, values: [undefined] } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: itemIndexes, id: key }
            })
        })

        // WIP refresh edit tools after resetting
    }

    function keydown(e: KeyboardEvent) {
        // "SlidesEditor" does this
        if (embedded) return
        if (document.activeElement?.closest(".edit")) return

        // move items with arrow keys
        if (e.key.includes("Arrow") && $activeEdit.items.length) {
            e.preventDefault()

            const key = ["ArrowLeft", "ArrowRight"].includes(e.key) ? "left" : "top"
            let value = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1
            if (e.ctrlKey || e.metaKey) value *= 10

            let selectedItems: number[] = $activeEdit.items || allSlideItems.map((_, i) => i)
            if (!selectedItems.length) return

            let values: string[] = []

            selectedItems.forEach((index) => {
                let item = allSlideItems[index]
                if (!item) return

                let previousItemValue = Number(getStyles(item.style, true)?.[key] || "0")
                let newValue = previousItemValue + value + "px"

                values.push(addStyleString(item.style, [key, newValue]))
            })

            if (activeId) {
                history({
                    id: "UPDATE",
                    oldData: { id: activeId },
                    newData: { key: "items", subkey: "style", data: values, indexes: selectedItems },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            let ref = getLayoutRef()
            let slideId = ref[activeSlide ?? ""]?.id

            history({
                id: "setItems",
                newData: { style: { key: "style", values } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: selectedItems, override: "slideitem_" + slideId + "_items_" + selectedItems.join(",") }
            })
        }
    }

    $: slideActive = !!((slides?.length && showIsActive && activeSlide !== null) || activeId)
    let profile = getAccess("shows")

    $: currentShow = $showsCache[$activeShow?.id || ""]
    $: isLocked = activeId ? false : currentShow?.locked || isSlideLocked($activeShow?.id || "", ref[activeSlide]?.id || "", currentShow) || profile.global === "read" || profile[currentShow?.category || ""] === "read"

    // BACKGROUND, only inside of the Present page

    $: isScripture = currentShow?.reference?.type === "scripture"
    // the ticked slides and the open one. Scripture always gets the same on all of it
    let backgroundIndexes: number[] | "all" = []
    $: if (openTool === "background") backgroundIndexes = isScripture ? "all" : [$tickedSlides, $activeEdit, $showsCache] && getSelectedSlideIndexes($activeShow?.id || "")
    // $: isDefault = $activeEdit.type === "overlay" ? $overlays[activeId || ""]?.isDefault : $activeEdit.type === "template" ? $templates[activeId || ""]?.isDefault : false
    $: overflowHidden = !!(isShow || $activeEdit.type === "template" || $activeEdit.type === "overlay")

    $: currentCopied = $copyPasteEdit[type]
    $: currentItemStyle = getItemsStyle($showsCache[$activeEdit?.id || $activeShow?.id || ""])
    $: copiedStyleDifferent = currentCopied && JSON.stringify(currentCopied) !== JSON.stringify(currentItemStyle)

    // function copyToCreateData() {
    //     const slide = $activeEdit?.type === "overlay" ? $overlays[activeId || ""] : $activeEdit?.type === "template" ? $templates[activeId || ""] : null
    //     if (!slide) return

    //     const newSlide = {
    //         isDefault: true,
    //         name: slide.name,
    //         color: slide.color || null,
    //         category: slide.category,
    //         items: trimItems(clone(slide.items))
    //         // settings
    //     } as typeof slide

    //     navigator.clipboard.writeText(JSON.stringify(newSlide))
    //     newToast("Copied!")

    //     function trimItems(items: Item[]) {
    //         items.forEach((item) => {
    //             if (item.type === "text") delete item.type

    //             item.lines?.forEach((line, lineIndex) => {
    //                 line.align = (line.align || "").replaceAll(";;", ";")
    //                 if (line.align === ";") line.align = ""

    //                 line.text.forEach((text) => {
    //                     text.value = text.value ? (lineIndex + 1).toString() : ""
    //                     text.style = text.style.replace("color:#FFFFFF;", "")
    //                 })
    //             })
    //         })
    //         return items
    //     }
    // }

    // custom local fonts (likely from PPT import)
    $: customLocalFonts = showIsActive ? $showsCache[$activeEdit?.id || $activeShow?.id || ""]?.settings?.customFonts || [] : []
</script>

<svelte:window on:keydown={keydown} />

<div class="main border editTools" class:embedded class:isTall={openTool === "slide" || openTool === "filters"} class:isLocked inert={(embedded && isLocked) || undefined}>
    {#if slideActive && (embedded || !isLocked)}
        {#if embedded}
            <ToolTabs {tabs} active={openTool} on:press={(e) => pressTab(e.detail)} />
            {#if openTool === "text" && item && isTextItem(item)}<div class="controls"><slot /></div>{/if}
        {:else}
            <Tabs {tabs} bind:active {overflowHidden} />
        {/if}

        {#if openTool === "text"}
            <div class="content">
                {#if item}
                    {#key item.type || "text"}
                        <BoxStyle id={item?.type || "text"} bind:allSlideItems bind:item {customLocalFonts} />
                    {/key}
                {:else if !embedded}
                    <Center faded>
                        <T id="empty.items" />
                    </Center>
                {/if}
            </div>
        {:else if openTool === "item"}
            <div class="content">
                <ItemStyle bind:allSlideItems bind:item />
            </div>
        {:else if openTool === "filters"}
            <div class="content">
                <SlideFilters />
            </div>
        {:else if openTool === "background"}
            <!-- it scrolls, so the slide above the other slides stays in view -->
            <div class="content backgroundContent" style="max-height: max(90px, calc(100vh - {$drawer.height + 270}px));">
                <BackgroundTools showId={$activeShow?.id || ""} indexes={backgroundIndexes} openIndex={activeSlide} {isScripture} disabled={isLocked || !currentShow || !canChangeShow(currentShow)}>
                    <p class="for">
                        {#if isScripture}
                            <T id="present.for_scripture" />
                        {:else if backgroundIndexes.length > 1}
                            {translateText("present.for_slides", $dictionary).replace("$1", backgroundIndexes.length.toString())}
                        {:else}
                            <T id="present.for_slide" />
                        {/if}
                    </p>
                </BackgroundTools>
            </div>
        {:else if openTool === "slide"}
            <div class="content">
                {#if embedded}
                    <SlideTools bind:allSlideItems />
                {:else if $activeEdit.type === "template"}
                    <TemplateStyle bind:allSlideItems />
                {:else if $activeEdit.type === "overlay"}
                    <OverlayStyle bind:allSlideItems />
                {:else}
                    <SlideStyle bind:allSlideItems />
                {/if}
            </div>
        {/if}

        {#if openTool && openTool !== "background" && (item || openTool === "slide" || openTool === "filters")}
            <FloatingInputs>
                {#if copiedStyleDifferent}
                    <MaterialButton icon="paste" title="actions.paste" on:click={() => pasteStyle()}>
                        <T id="actions.paste" />
                    </MaterialButton>

                    <div class="divider"></div>
                {/if}
                {#if currentCopied && !copiedStyleDifferent}
                    {#if isShow}
                        {#if active === "filters"}
                            <MaterialButton icon="down" title="actions.to_following" on:click={() => pasteStyle(false, true)}>
                                <!-- <T id="actions.to_following" /> -->
                            </MaterialButton>

                            <div class="divider"></div>
                        {/if}
                        <MaterialButton icon="paste" title="actions.to_all" on:click={() => pasteStyle(true)}>
                            <T id="actions.to_all" />
                        </MaterialButton>
                    {/if}
                {:else}
                    <MaterialButton disabled={!currentItemStyle?.length} title="actions.copy" on:click={copyStyle}>
                        <Icon id="copy" white={copiedStyleDifferent} />
                        {#if !copiedStyleDifferent}<T id="actions.copy" />{/if}
                    </MaterialButton>
                {/if}

                <div class="divider"></div>

                <!-- && !copiedStyleDifferent -->
                {#if currentCopied}
                    <MaterialButton icon="clear" title="clear.general: formats.clipboard" on:click={clearClipboard}></MaterialButton>
                {:else}
                    <MaterialButton icon="reset" title="actions.reset" disabled={embedded && active === "item" && !$activeEdit.items.length && allSlideItems.length > 1} on:click={reset}>
                        <!-- {#if !isShow}<T id="actions.reset" />{/if} -->
                    </MaterialButton>
                {/if}
            </FloatingInputs>
        {/if}

        <!-- <span style="display: flex;flex-wrap: wrap;white-space: nowrap;">
            {#if $activeEdit.type === "template" || $activeEdit.type === "overlay"}
                <Button style="flex: 1;" title={translateText("actions.copy")} on:click={copyToCreateData} dark center>
                    <Icon id="copy" right />
                    DEV: Copy to "createData"
                </Button>
            {/if}
        </span> -->
    {:else if embedded}
        <div />
    {:else if isLocked}
        <Center faded>
            <Icon id="lock" size={2} white />
            <p style="margin-top: 8px;"><T id="output.state_locked" /></p>
        </Center>
    {:else}
        <Center faded>
            <T id="empty.slides" />
        </Center>
    {/if}
</div>

<style>
    .main {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        height: 100%;
    }

    .content {
        height: 100%;
        overflow-y: auto;
        overflow-x: hidden;

        padding-bottom: 50px;
    }
    /* Present page: the tabs, the text controls, and one row with the tools and the small buttons to copy a style */
    .embedded {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        height: auto;
        overflow: visible;
        border: none;
    }
    .embedded > :global(.toolTabs),
    .embedded .controls {
        grid-column: 1 / -1;
    }
    .embedded .content {
        position: relative;
        height: auto;
        min-height: 9px;
        padding: 0 0 9px 14px;
        overflow: visible;
    }
    .embedded > .content:nth-child(2) {
        padding-top: 9px;
    }
    .embedded > .content.content.backgroundContent {
        grid-column: 1 / -1;
        display: flex;
        flex-direction: column;
        padding: 0;
        overflow: hidden auto;
    }
    /* the controls in it are faded on their own */
    .embedded.isLocked > .content.content.backgroundContent {
        opacity: 1;
    }
    .for {
        flex-shrink: 0;
        padding: 9px 14px 0;
        white-space: normal;
        font-size: 0.85em;
    }
    /* the slide in the editor is the large picture here, so it keeps some height */
    :global(.tools:has(.backgroundContent) ~ .editor) {
        min-height: 132px !important;
    }
    .embedded.isLocked .content,
    .embedded.isLocked > :global(.row) {
        opacity: 0.5;
    }
    .embedded > :global(.row) {
        --size: 28px;
        position: static;
        align-self: start;
        margin: 0 14px 0 6px;
        max-width: none;
        background: none;
        border-radius: 4px;
        box-shadow: none;
        backdrop-filter: none;

        /* only the icons */
        font-size: 0;
    }
    .embedded > .content:nth-child(2) + :global(.row) {
        margin-top: 9px;
    }
    .embedded.isTall > .content:nth-child(2) + :global(.row) {
        align-self: center;
        margin-top: 0;
    }
    .embedded > :global(.row button) {
        padding: 0 5px !important;
        font-size: 0;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .embedded > :global(.row button) {
            padding: 0 3px !important;
        }
    }

    /* the filters of the slide are always visible */
    .embedded .content > :global(.tools:not(.toolWindow)) {
        padding: 0;
    }
    .embedded .content > :global(.tools:not(.toolWindow) > .section) {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 4px 8px;
        border: none;
    }
    .embedded .content > :global(.tools:not(.toolWindow) > .section > .title) {
        grid-column: 1 / -1;
    }
    .embedded .content > :global(.tools:not(.toolWindow) > .section:only-child > .title) {
        display: none;
    }

    .content :global(section) {
        padding: 10px;
        /* flex: 1; */
        /* height: 100%; */
    }
    .content :global(section div) {
        display: flex;
        justify-content: space-between;
    }
</style>
