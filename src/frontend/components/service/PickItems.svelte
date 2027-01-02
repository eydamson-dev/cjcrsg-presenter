<script lang="ts">
    import { onMount } from "svelte"
    import { get } from "svelte/store"
    import { activePopup, activeProfile, cachedShowsData, categories, contextActive, dictionary, popupData, projects, projectTemplates, quickSearchActive, shows, showsCache, sortedShowsList } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { customIconsColors } from "../../values/customIcons"
    import VirtualList from "../drawer/VirtualList.svelte"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { loadShows } from "../helpers/setShow"
    import { getCachedShow } from "../helpers/show"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getItemIcon, type ItemKind } from "../library/kinds"
    import { createFromButton } from "../main/popups/createShow/newItem"
    import { openLyricsSearch } from "../main/popups/SearchLyrics.svelte"
    import LiveLyrics from "../present/LiveLyrics.svelte"
    import LiveThumbnails from "../present/LiveThumbnails.svelte"
    import { createSongWithLyrics } from "../show/lyrics/foundLyrics"
    import { addToOpenService, canAddToService, openService, removeFromOpenService } from "./openService"
    import { getPickList, getServiceItems, getServiceLine, isSearch } from "./pickItems"

    // read once, so the list stays the same while the window closes
    const kind: ItemKind = get(popupData).kind || "song"
    const isSong = kind === "song"

    $: access = $activeProfile ? getAccess("shows") : {}
    $: canCreate = !["read", "none"].includes(access.global || "")

    let search = ""
    $: list = getPickList(kind, $sortedShowsList, $categories, access, search)

    $: serviceItems = $openService ? ($openService.isTemplate ? $projectTemplates : $projects)[$openService.id]?.shows || [] : []
    $: inService = getServiceItems(serviceItems, kind, $shows, $categories)
    $: inServiceIds = new Set(inService.map((a) => a.id))
    $: line = getServiceLine(inService)

    // the pressed one, or the first of the list
    let pressedId = ""
    $: open = list.find((a) => a.id === pressedId) || list[0]
    $: openId = open?.id || ""
    $: if (openId) loadShows([openId])
    $: currentShow = $showsCache[openId]
    $: layoutId = currentShow?.settings?.activeLayout || ""
    $: layoutSlides = currentShow ? getCachedShow(openId, layoutId, $cachedShowsData)?.layout || [] : []
    $: slidesData = { showId: openId, currentShow: currentShow!, layoutSlides, liveSlides: [], liveIndex: -1, isLocked: true }

    let listElem: HTMLElement | undefined
    function searched() {
        pressedId = ""
        listElem?.querySelector("svelte-virtual-list-viewport")?.scrollTo(0, 0)
    }

    function toggle(id: string) {
        if (inServiceIds.has(id)) removeFromOpenService(id)
        else addToOpenService({ id })
    }

    function createNew() {
        const query = search.trim()
        const name = isSearch(query) ? query.charAt(0).toUpperCase() + query.slice(1) : ""
        activePopup.set(null)
        createFromButton(kind, name)
    }

    // Runs before the shortcuts of the app, so no key in this window changes the screen
    function keydown(e: KeyboardEvent) {
        if ($activePopup !== "pick_items" || $contextActive || $quickSearchActive) return
        // the keys that clear the screen, and the ones held with Ctrl or Alt, still work
        if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return

        e.stopPropagation()

        if (e.key === "Escape") {
            e.preventDefault()
            activePopup.set(null)
        } else if (e.key === "Enter" && e.target === input) {
            e.preventDefault()
            if (!e.repeat && openId && !inServiceIds.has(openId)) addToOpenService({ id: openId })
        }
    }

    let input: HTMLInputElement
    onMount(() => input.focus())
</script>

<svelte:window on:keydown|capture={keydown} />

<div class="pickItems">
    <div class="left">
        <label class="search">
            <Icon id="search" size={1} white />
            <input bind:this={input} class="edit" type="text" placeholder={translateText(isSong ? "start.search_songs" : "start.search_presentations", $dictionary)} bind:value={search} on:input={searched} />
        </label>

        <div class="list" bind:this={listElem}>
            {#if list.length}
                <VirtualList items={list} itemHeight={40} let:item={show}>
                    {@const icon = getItemIcon(show, $categories, $showsCache[show.id]?.reference?.type)}
                    {@const added = inServiceIds.has(show.id)}
                    <!-- the cursor stays in the search when these are pressed -->
                    <div class="row" class:open={show.id === openId}>
                        <button class="name" on:mousedown|preventDefault on:click={() => (pressedId = show.id)}>
                            <Icon id={icon} custom color={customIconsColors[icon] || ""} white boxed />
                            <span>{show.name}</span>
                        </button>
                        <button class="mark" class:added disabled={!$canAddToService} data-title={translateText(added ? "start.take_out" : "context.addToProject", $dictionary)} on:mousedown|preventDefault on:click={() => toggle(show.id)}>
                            <Icon id={added ? "check" : "add"} size={1.25} white />
                        </button>
                    </div>
                </VirtualList>
            {:else if isSearch(search)}
                <p class="empty">{translateText(isSong ? "show.nothing_in_songs" : "show.nothing_in_presentations", $dictionary)} "{search.trim()}"</p>
                {#if isSong && canCreate}
                    <!-- the same line as in the drawer -->
                    <MaterialButton class="online" style="width: 100%;min-height: 40px;padding: 8px 12px;border-radius: 12px;justify-content: flex-start;font-size: 0.9em;font-weight: normal;background-color: rgb(255 255 255 / 0.05);" on:click={() => openLyricsSearch(search.trim(), createSongWithLyrics)}>
                        <Icon id="web" size={0.9} />
                        <span class="onlineText"><T id="drawer.search_lyrics" index={0} /><b>{search.trim()}</b><T id="drawer.search_lyrics" index={1} /></span>
                    </MaterialButton>
                {/if}
            {:else}
                <p class="empty">{translateText(isSong ? "show.no_songs" : "show.no_presentations", $dictionary)}</p>
            {/if}
        </div>

        {#if canCreate}
            <button class="new" on:click={createNew}>
                <Icon id="add" size={1.1} white />
                {translateText(isSong ? "new.song" : "new.presentation", $dictionary)}
            </button>
        {/if}
    </div>

    <div class="right">
        <div class="header">
            <h2>{open?.name || ""}</h2>
            <MaterialButton icon="close" iconSize={1.3} title="actions.close [esc]" style="padding: 8px;" on:click={() => activePopup.set(null)} />
        </div>

        {#key openId}
            <div class="words">
                {#if currentShow}
                    <!-- only to read: nothing in it can be pressed or dragged -->
                    <div class="still">
                        {#if !layoutSlides.length}
                            <p class="empty">{translateText(isSong ? "present.empty_song" : "empty.slides", $dictionary)}</p>
                        {:else if isSong}
                            <LiveLyrics {...slidesData} />
                        {:else}
                            <LiveThumbnails {...slidesData} />
                        {/if}
                    </div>
                {/if}
            </div>
        {/key}

        {#if inService.length}
            <div class="line">
                <span class="faded label">{translateText("start.in_the_service", $dictionary)}</span>
                <div class="names">
                    <div class="entries">
                        {#each line.shown as item (item.id)}
                            <span class="entry">
                                <span class="divider" />
                                <span class="entryName">{item.name}</span>
                            </span>
                        {/each}
                        {#if line.more}
                            <span class="faded more">{translateText("start.and_more", $dictionary).replace("{}", String(line.more))}</span>
                        {/if}
                    </div>
                </div>
            </div>
        {/if}

        <div class="doneWrap">
            <button class="done" on:click={() => activePopup.set(null)}>{translateText("actions.done", $dictionary)}</button>
        </div>
    </div>
</div>

<style>
    .pickItems {
        display: flex;
        width: min(920px, calc(100vw - 40px));
        height: min(620px, calc(100vh - 40px - var(--top-height, 0px)));
        font-size: 1rem;
    }

    .left {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 10px;
        width: 390px;
        padding: 16px;
        background-color: var(--primary-darker);
    }
    @media screen and (max-width: 999px) {
        .left {
            width: 45%;
        }
    }

    button {
        font: inherit;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }

    .search,
    .new {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        height: 40px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 50px;
    }
    .search {
        gap: 10px;
        padding: 0 18px;
        cursor: text;
    }
    .search:focus-within {
        border-color: var(--secondary);
    }
    .search input {
        flex: 1;
        min-width: 0;
        font: inherit;
        color: var(--text);
        background: none;
        border: none;
        outline: none;
    }
    .new {
        justify-content: center;
        gap: 10px;
        font-weight: bold;
    }
    .new :global(svg) {
        color: var(--secondary);
    }
    .new:hover {
        background-color: var(--primary);
    }

    .list {
        flex: 1;
        min-height: 0;
    }

    .row {
        display: flex;
        height: 40px;
        border-radius: 12px;
    }
    .row:hover {
        background-color: rgb(255 255 255 / 0.05);
    }
    .row.open {
        background-color: rgb(140 158 230 / 0.18);
    }

    .name {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 0 12px;
        text-align: start;
    }
    .name span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    .mark {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 48px;
    }
    .mark :global(svg) {
        opacity: 0.6;
    }
    .mark:hover :global(svg) {
        opacity: 1;
    }
    .mark.added :global(svg) {
        color: var(--secondary);
        opacity: 1;
    }
    .mark:disabled {
        cursor: default;
        opacity: 0.4;
    }

    .right {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px 20px;
        background-color: var(--primary);
    }

    .header {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 40px;
    }
    h2 {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 21px;
        font-weight: bold;
        color: var(--text);
    }

    .words {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
    }
    .still {
        pointer-events: none;
    }

    .empty {
        padding: 20px 14px;
        white-space: normal;
        overflow-wrap: anywhere;
        text-align: center;
        opacity: 0.6;
    }

    .onlineText {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: pre;
    }

    .line {
        display: flex;
        align-items: flex-start;
        padding-top: 12px;
        border-top: 1px solid var(--primary-lighter);
        font-size: 13px;
    }
    .faded {
        opacity: 0.55;
    }
    .label {
        margin-inline-end: 10px;
    }
    .names {
        flex: 1;
        min-width: 0;
        overflow: hidden;
    }
    /* the divider before the first name of each line is outside, so it is not seen */
    .entries {
        display: flex;
        flex-wrap: wrap;
        row-gap: 4px;
        margin-inline-start: -11px;
    }
    .entry {
        display: flex;
        align-items: center;
        min-width: 0;
        margin-inline-end: 10px;
    }
    .entryName {
        max-width: 190px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .divider {
        width: 1px;
        height: 12px;
        flex-shrink: 0;
        margin-inline-end: 10px;
        background-color: rgb(255 255 255 / 0.3);
    }
    .more {
        margin-inline-start: 11px;
    }

    .doneWrap {
        display: flex;
        justify-content: center;
        flex-shrink: 0;
    }
    .done {
        width: 300px;
        max-width: 100%;
        height: 40px;
        font-weight: bold;
        color: var(--secondary-text);
        background-color: var(--secondary);
        border-radius: 50px;
    }
</style>
