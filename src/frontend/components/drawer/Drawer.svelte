<script lang="ts">
    import { onDestroy } from "svelte"
    import { activeDrawerTab, activeEdit, activeFocus, activePage, activePopup, activeProject, activeShow, activeTriggerFunction, dictionary, drawer, drawerOpenedInEdit, drawerTabsData, focusMode, labelsDisabled, mediaOptions, os, previousShow, projects, quickTextCache, scriptureSettings, selected, showsCache, special } from "../../stores"
    import { DEFAULT_DRAWER_HEIGHT, DEFAULT_WIDTH, MENU_BAR_HEIGHT } from "../../utils/common"
    import { startResizing, stopResizing } from "../../utils/cursor"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { getNormalizedKey, shouldOpenReplace } from "../../utils/shortcuts"
    import { isTypingTarget } from "../../utils/shortcutsHelper"
    import Content from "../drawer/Content.svelte"
    import Navigation from "../drawer/Navigation.svelte"
    import { history } from "../helpers/history"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import { selectTextOnFocus } from "../helpers/inputActions"
    import { setOutput } from "../helpers/output"
    import { loadShows } from "../helpers/setShow"
    import { getLayoutRef } from "../helpers/show"
    import { updateOut } from "../helpers/showActions"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getOpenKind } from "../library/openKind"
    import { getOpenButtonId, getTabButtons, openTabButton, type TabButton } from "../library/tabButtons"
    import { getOpenHeight } from "../service/drawerSpace"
    import { getVisibleTabs } from "../service/drawerTabs"
    import Resizeable from "../system/Resizeable.svelte"
    import { takeKeptSearch } from "./alsoFound"
    import Info from "./info/Info.svelte"

    const minHeight = 40
    const topHeight = 40
    let maxHeight = window.innerHeight - topHeight - ($os.platform === "win32" ? MENU_BAR_HEIGHT - 0.3 : 0)
    $: height = $drawer.height

    let move = false
    let mouse: null | { x: number; y: number; offsetY: number } = null
    function mousedown(e: any) {
        if (e.target.closest(".searchField")) return

        startResizing("ns-resize")

        maxHeight = window.innerHeight - topHeight - ($os.platform === "win32" ? MENU_BAR_HEIGHT - 0.3 : 0)
        mouse = {
            x: e.clientX,
            y: e.clientY,
            offsetY: window.innerHeight - height - e.clientY
        }
    }

    // open drawer if autoclosed
    $: isPresentPage = $activePage === "show" || $activePage === "bible"
    $: if (isPresentPage && $drawer.autoclosed) setTimeout(() => drawer.set({ height: $drawer.stored ?? DEFAULT_DRAWER_HEIGHT, stored: null }), 100)

    let animFrame: number | null = null
    function mousemove(e: any) {
        if (!mouse) return

        if ($selected?.id || $selected?.data?.length) selected.set({ id: null, data: [] })

        if (animFrame) return
        animFrame = requestAnimationFrame(() => {
            animFrame = null
            if (!mouse) return

            const newHeight = getHeight(window.innerHeight - e.clientY - mouse.offsetY)
            if (newHeight !== $drawer.height) {
                drawer.set({ height: newHeight, stored: null })

                const isClosed = newHeight <= minHeight
                if (isClosed) drawerOpenedInEdit.set(false)
                else if ($activePage === "edit") drawerOpenedInEdit.set(true)
            }
        })
    }

    function getHeight(height: number) {
        if (height < minHeight * 2) return minHeight
        if (height > maxHeight) return maxHeight
        move = true
        return height
    }

    $: storeHeight = $drawer.stored
    function click(e: any) {
        // the search field never opens or closes the drawer (the path still has it after the clear button is gone)
        if (e?.composedPath().includes(searchField)) {
            move = false
            return
        }

        if ((height > minHeight && e?.target?.closest("button")) || move || e?.target instanceof HTMLInputElement) {
            move = false
            return
        }

        if (height > minHeight) {
            // close drawer
            if (e === null || e?.target.classList.contains("top") || e?.target?.closest("#" + $activeDrawerTab)) closeDrawer()
            drawerOpenedInEdit.set(false)
            return
        }

        // open drawer
        drawer.set({ height: getOpenHeight(storeHeight), stored: null })
        if ($activePage === "edit") drawerOpenedInEdit.set(true)

        // if drawer is closed when searching, set category to "all"
        if (e === null && ["shows", "overlays", "templates", "media", "audio"].includes($activeDrawerTab)) {
            if ($activeDrawerTab === "media") mediaOptions.update((a) => ({ ...a, view: "all" }))
            setDrawerTabData($activeDrawerTab, "all")
        }
    }

    function closeDrawer() {
        drawer.set({ height: minHeight, stored: height })
        drawerOpenedInEdit.set(false)
    }

    // the button is gone as soon as it's closed, and then the bar behind it would open it again with the same click
    const closeAfterClick = () => setTimeout(closeDrawer)

    function mouseup(e: any) {
        if (animFrame) {
            cancelAnimationFrame(animFrame)
            animFrame = null
        }
        if (mouse) {
            stopResizing()
            mouse = null
        }
        if (!e.target.closest(".top")) move = false
    }

    onDestroy(() => {
        if (animFrame) cancelAnimationFrame(animFrame)
        if (mouse) stopResizing()
    })

    // songs and presentations are two buttons for one tab
    $: openButton = getOpenButtonId($activeDrawerTab, getOpenKind($special))
    $: activeTab = openButton
    function openDrawerTab(button: TabButton) {
        if (openButton === button.id) return

        // open visually immediately
        activeTab = button.id

        // allow click event first
        setTimeout(() => {
            openTabButton(button)

            // remove focus for search function to work
            setTimeout(() => (document.activeElement as any)?.blur(), 10)
        }, 10)
    }

    let searchValue = ""
    $: if (openButton) searchValue = takeKeptSearch()
    // single space normalization for search input
    const removeWhitespace = (v: string) => v.trim().replace(/\s+/g, " ")
    $: searchValue = removeWhitespace(searchValue) + (searchValue.endsWith(" ") ? " " : "")
    function search() {
        if (storeHeight === null && $drawer.height > minHeight) return

        click(null)
        // if ($activeDrawerTab === "shows") {
        // }
    }

    let firstMatch: null | any = null
    let searchElem: HTMLInputElement | undefined
    let searchField: HTMLElement | undefined
    async function keydown(e: KeyboardEvent) {
        if (e.shiftKey || e.altKey) return

        const ctrlKey = e.ctrlKey || e.metaKey ? getNormalizedKey(e) : ""

        if (ctrlKey === "f") {
            if ($activePopup === "show" || shouldOpenReplace()) return
            focusSearch()

            // auto change to "Shows" tab, when closed on a "Media" tab, as commonly people don't change back after adding backgrounds
            // (not really needed as we have Quick search)
            const isClosed = $drawer.height <= minHeight
            const mediaTab = ["media", "audio"].includes($activeDrawerTab)
            if (isClosed && mediaTab) {
                activeDrawerTab.set("shows")
                setDrawerTabData("shows", "all")
            }
        } else if (ctrlKey === "d" && !isTypingTarget(document.activeElement)) {
            if (!$selected?.id && !$activeEdit.items.length) click(null)
        } else if (e.key === "Enter") {
            if (document.activeElement !== searchElem || !searchValue.trim().length || !firstMatch) return
            if ($activeDrawerTab !== "shows") return

            let match = $activeShow?.data?.searchInput === true ? { id: $activeShow.id } : firstMatch

            // create from search
            if (match === "SEARCH_CREATE") {
                const name = searchValue.trim()
                quickTextCache.set({ name: name[0]?.toUpperCase() + name.slice(1), text: "", fromSearch: true })
                activePopup.set("show")
                return
            }

            if (!$activeProject) {
                // open the show
                if ($focusMode) activeFocus.set({ id: match.id, type: "show" })
                else activeShow.set({ id: match.id, type: "show" })
                return
            }

            // play
            if (e.ctrlKey || e.metaKey) {
                const showId = match.id
                await loadShows([showId])
                if (!$showsCache[showId]) return

                let layoutRef = getLayoutRef(showId)
                let firstEnabledIndex = layoutRef.findIndex((a) => !a.data.disabled)
                if (firstEnabledIndex === -1) return

                updateOut("active", firstEnabledIndex, layoutRef)
                setOutput("slide", { id: showId, layout: $showsCache[showId].settings.activeLayout, index: firstEnabledIndex })
                return
            }

            searchElem.select()
            const currentIndex = $focusMode ? $activeFocus?.index : $activeShow?.index
            let newIndex = (currentIndex ?? $projects[$activeProject]?.shows?.length - 1) + 1
            if (isPresentPage) history({ id: "UPDATE", newData: { key: "shows", index: newIndex, data: { id: match.id } }, oldData: { id: $activeProject }, location: { page: "show", id: "project_ref" } })
            if ($focusMode) activeFocus.set({ ...match, index: newIndex, type: "show" })
            else activeShow.set({ ...match, index: newIndex })
            searchValue = ""
        }
    }

    function searchKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            // only leave the field, so nothing else reacts to Escape
            e.preventDefault()
            e.stopPropagation()
            searchValue = ""
            searchElem?.blur()
        }
    }

    $: if ($activeShow?.type === undefined || $activeShow?.type === "show") previousShow.set(JSON.stringify($activeShow))

    const tabs = getTabButtons()

    // the tabs that are not used every week are behind "More"
    let showAllTabs = false
    $: allowedTabs = tabs.filter(({ tab }) => $drawerTabsData[tab]?.enabled !== false && getAccess(tab).global !== "none" && (!$focusMode || !hiddenInFocusMode.includes(tab)))
    $: visibleTabs = getVisibleTabs(allowedTabs, activeTab, showAllTabs || $focusMode)

    $: if ($activeTriggerFunction === "drawer_search") focusSearch()
    function focusSearch() {
        // the tab might be changing right now
        setTimeout(() => {
            searchElem?.focus()
            searchElem?.select()
        }, 10)
    }

    const hiddenInFocusMode = ["templates", "calendar"]
</script>

<svelte:window on:mouseup={mouseup} on:mousemove={mousemove} on:keydown={keydown} />

<!-- <Resizeable id="drawer" side="bottom" minWidth={50}> -->
<section class="drawer" style="height: {height}px">
    <div
        class="top context #drawer_top"
        on:mousedown={mousedown}
        on:click={click}
        on:keydown={() => {
            // does not work and prevents search input keys
            // if (e.key === "Enter" || e.key === " ") {
            //     e.preventDefault()
            //     click(e)
            // }
        }}
    >
        <!-- role="button"
        tabindex="0" -->
        <span class="tabs">
            {#each tabs as tab, i}
                {#if visibleTabs.includes(tab)}
                    <!-- overflow: unset; -->
                    <MaterialButton id={tab.id} style="border-radius: 0;border-bottom: 2px solid var(--primary);padding: 0.2em 0.8em;" class="context #drawer_top" title="<b>{tab.name.split('.')[0]}.{tab.name.split('.')[1]}</b>{tab.title ? `\n${tab.title}` : ''} [Ctrl+{i + 1}]" isActive={activeTab === tab.id} on:click={() => openDrawerTab(tab)} on:dblclick={closeDrawer}>
                        <Icon id={tab.icon} size={1.3} white={activeTab === tab.id} />
                        {#if !$labelsDisabled && !$focusMode}
                            <span><T id={tab.name} /></span>
                        {/if}
                    </MaterialButton>
                {/if}
            {/each}
            {#if !$focusMode && (showAllTabs || visibleTabs.length < allowedTabs.length)}
                <span class="moreTabs" role="none" on:click|stopPropagation>
                    <MaterialButton id="moreTabs" style="height: 100%;border-radius: 0;padding: 0.2em 0.8em;" title={showAllTabs ? "drawer.fewer_tabs" : "drawer.more_tabs"} on:click={() => (showAllTabs = !showAllTabs)}>
                        <T id={showAllTabs ? "drawer.fewer" : "drawer.more"} />
                    </MaterialButton>
                </span>
            {/if}
        </span>

        <span class="searchField" bind:this={searchField}>
            <span class="searchIcon" role="none" data-title={translateText("tabs.search_tip [Ctrl+F]", $dictionary)} on:click={() => searchElem?.focus()}>
                <Icon id="search" size={1.1} white />
            </span>
            <input bind:this={searchElem} class="search edit drawer_search" type="text" placeholder={translateText("main.search", $dictionary)} bind:value={searchValue} on:input={search} on:keydown={searchKeydown} use:selectTextOnFocus />
            {#if $activeDrawerTab === "scripture"}
                <span class="autocomplete">
                    <Icon id="autofill" white />
                </span>
                <span class="fieldButton" role="none" on:mousedown|stopPropagation on:mouseup|stopPropagation>
                    <Button style="height: 100%;padding: 0 6px;" title={translateText("edit.options", $dictionary)} on:click={() => activePopup.set("drawer_search_options")}>
                        <Icon id="options" white={!$scriptureSettings.enterSwapped} />
                    </Button>
                </span>
            {/if}
            {#if searchValue.length}
                <span class="fieldButton">
                    <Button
                        style="height: 100%;padding: 0 6px;"
                        title={translateText("clear.search", $dictionary)}
                        on:click={() => {
                            searchValue = ""
                            searchElem?.focus()
                        }}
                    >
                        <Icon id="clear" white />
                    </Button>
                </span>
            {/if}
        </span>

        {#if height > minHeight && isPresentPage && !$focusMode}
            <span class="closeDrawer" role="none" on:click|stopPropagation>
                <MaterialButton id="closeDrawer" icon="expand" style="height: 100%;border-radius: 0;padding: 0.2em 0.8em;" title="drawer.close_tip [Ctrl+D]" on:click={closeAfterClick}>
                    <T id="actions.close" />
                </MaterialButton>
            </span>
        {/if}
    </div>

    <div class="content">
        <Resizeable id="leftPanelDrawer">
            <Navigation id={$activeDrawerTab} />
        </Resizeable>
        <Content id={$activeDrawerTab} bind:searchValue bind:firstMatch />
        <Resizeable id="rightPanelDrawer" let:width side="right">
            <div class="right" class:row={width > DEFAULT_WIDTH * 1.8}>
                <Info id={$activeDrawerTab} />
            </div>
        </Resizeable>
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100px;
        z-index: 20;

        background-color: var(--primary);

        /* box-shadow: 0 -2px 14px rgb(0 0 0 / 0.12); */
    }

    .top {
        position: relative;
        height: 40px;
        display: flex;
        padding-top: 4px;

        box-shadow: 0 -1.8px 8px rgb(0 0 0 / 0.2);
        z-index: 1;
    }
    .top::after {
        content: "";
        background-color: var(--primary-lighter);
        position: absolute;
        top: 0;
        width: 100%;
        height: 4px;
        cursor: ns-resize;
    }

    .top .tabs {
        display: flex;
        overflow-x: auto;
        overflow-y: hidden;
    }

    .moreTabs,
    .closeDrawer {
        display: flex;
        flex-shrink: 0;
        height: 100%;
    }
    .closeDrawer {
        margin-inline-start: auto;
    }

    /* shrinks before the tabs do */
    .searchField {
        display: flex;
        align-items: center;
        align-self: center;
        flex: 0 100 340px;
        min-width: 110px;
        height: 28px;
        margin-inline: 24px 8px;
        overflow: hidden;

        background-color: rgb(0 0 0 / 0.2);
        border: 1px solid var(--secondary);
        border-radius: 4px;
    }
    .searchField:focus-within {
        box-shadow: 0 0 0 1px var(--secondary);
    }

    .searchIcon {
        display: flex;
        flex-shrink: 0;
        padding: 0 6px;
        cursor: text;
    }

    .search {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0 4px;

        background: transparent;
        color: var(--text);
        font-size: inherit;
        font-family: inherit;
        border: none;
        outline: none;
    }
    .search::placeholder {
        color: inherit;
        opacity: 0.4;
    }

    .fieldButton {
        display: flex;
        flex-shrink: 0;
        height: 100%;
    }
    .autocomplete {
        display: flex;
        flex-shrink: 0;
        opacity: 0.2;
        pointer-events: none;
    }

    .content {
        display: flex;
        height: calc(100% - 40px);
        justify-content: space-between;
    }

    .right {
        display: contents;
    }
    .right.row :global(.scroll.split) {
        flex-direction: row-reverse;
    }
    .right.row :global(.scroll.split .border) {
        border-inline-end: 2px solid var(--primary-lighter);
        overflow-y: auto;
    }
    /* scripture preview */
    .right.row :global(.scroll.split .zoomed) {
        flex: 1;
    }

    @media screen and (max-width: 750px) {
        .tabs span {
            display: none;
        }
    }
</style>
