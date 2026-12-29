<script lang="ts">
    import { tick } from "svelte"
    import type { DrawerTabIds } from "../../../types/Tabs"
    import { activeDrawerTab, activeEdit, activeFocus, activeMediaTagFilter, activePage, activeShow, activeTagFilter, drawer, drawerTabsData, focusMode, mediaOptions, special } from "../../stores"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import type { ItemKind } from "../library/kinds"
    import { getOpenKind, switchKind } from "../library/openKind"
    import { openBiblePage } from "../bible/openBible"
    import { openLyricsSearch } from "../main/popups/SearchLyrics.svelte"
    import AddToService from "../service/AddToService.svelte"
    import { canAddToService } from "../service/openService"
    import { createSongWithLyrics } from "../show/lyrics/foundLyrics"
    import { alsoFound, getRowsInView, keepSearch, markQuery, type FoundItem, type FoundTab } from "./alsoFound"

    /** room at the end for the buttons on top of the list */
    export let room = false

    const ROW_HEIGHT = 28

    $: ({ query, groups, bible, online, lyrics } = $alsoFound)

    // only the rows in view are drawn
    let lists: HTMLElement[] = []
    let rows: { start: number; end: number }[] = []
    $: if (groups || $drawer) tick().then(updateRows)
    function updateRows() {
        const newRows = groups.map(({ items }, i) => getRowsInView(items.length, ROW_HEIGHT, lists[i]?.getBoundingClientRect().top || 0, window.innerHeight))
        if (JSON.stringify(newRows) !== JSON.stringify(rows)) rows = newRows
    }

    $: openedId = $focusMode ? $activeFocus.id : $activeShow?.id
    function openItem({ id, type, name }: FoundItem) {
        if (type === "playlist") return openPlaylist(id)

        if ($focusMode) activeFocus.set({ id, type })
        else activeShow.set({ id, type, name })

        if (type === "image" || type === "video") activeEdit.set({ id, type: "media", items: [] })
        else if ($activeEdit.id) activeEdit.set({ type: "show", slide: 0, items: [], showId: $activeShow?.id })

        activePage.set("show")
    }

    function openTab(tab: FoundTab) {
        // everything that was found should be in the list
        if (tab === "songs") return openLibrary("song")
        if (tab === "presentations") return openLibrary("presentation")
        if (tab === "media") {
            activeMediaTagFilter.set([])
            mediaOptions.update((a) => ({ ...a, view: "all" }))
        }
        setDrawerTabData(tab, "all")
        changeTab(tab)
    }

    function openLibrary(kind: ItemKind) {
        activeTagFilter.set([])
        // the search field is emptied when songs or presentations take the place of what is open
        if ($activeDrawerTab !== "shows" || getOpenKind($special) !== kind) keepSearch(query)
        switchKind(kind)
        setDrawerTabData("shows", "all")
        activeDrawerTab.set("shows")
    }

    // the word is not kept, so all of the playlist is there
    function openPlaylist(id: string) {
        setDrawerTabData("audio", id)
        activeDrawerTab.set("audio")
    }

    function searchOnline() {
        // pictures only, set first so no videos are asked for
        mediaOptions.update((a) => ({ ...a, view: "image" }))
        // both at once, so the last online page is not loaded on the way
        drawerTabsData.update((a) => {
            const data = a.media || { enabled: true, activeSubTab: null }
            const site = data.openedSubSubTab?.online === "unsplash" ? "unsplash" : "pixabay"
            a.media = { ...data, activeSubTab: "online", openedSubSubTab: { ...data.openedSubSubTab, online: site } }
            return a
        })
        changeTab("media")
    }

    function changeTab(tab: DrawerTabIds) {
        if ($activeDrawerTab === tab) return
        keepSearch(query)
        activeDrawerTab.set(tab)
    }
</script>

<svelte:window on:scroll|capture={updateRows} on:resize={updateRows} />

{#if query && (groups.length || bible || online || lyrics)}
    <div class="alsoFound" class:room>
        {#if groups.length}
            <div class="title"><T id="drawer.also_found" /></div>
        {/if}

        {#each groups as { tab, items }, i (tab)}
            <div class="header">
                <span class="tab"><T id="tabs.{tab}" /></span>
                <span class="count">{items.length}</span>
                <!-- it would do nothing when the whole list is open already -->
                {#if !((tab === "media" || tab === "audio") && $activeDrawerTab === tab && $drawerTabsData[tab]?.activeSubTab === "all")}
                    <MaterialButton style="margin-inline-start: auto;height: 100%;min-height: 0;padding: 0 12px;color: var(--secondary);font-weight: normal;" on:click={() => openTab(tab)}>
                        <T id="drawer.open_{tab}" />
                    </MaterialButton>
                {/if}
            </div>

            <div class="list" bind:this={lists[i]} style="height: {items.length * ROW_HEIGHT}px;">
                {#each items.slice(rows[i]?.start || 0, rows[i]?.end || 0) as item, index (item.id)}
                    <div class="item" style="height: {ROW_HEIGHT}px;top: {((rows[i]?.start || 0) + index) * ROW_HEIGHT}px;">
                        <MaterialButton style="width: 100%;height: 100%;padding: 0 12px;font-weight: normal;" isActive={openedId === item.id} on:click={() => openItem(item)} tab>
                            <Icon id={item.icon} size={0.9} />
                            <span class="name">{@html markQuery(item.name, query)}</span>
                            <span class="kind" class:canAdd={$canAddToService}>
                                {#if item.kind}<T id={item.kind} replace={item.replace || []} />{/if}
                            </span>
                        </MaterialButton>

                        {#if $canAddToService && item.type !== "playlist"}
                            <AddToService item={item.type === "show" ? { id: item.id } : { id: item.id, name: item.name, type: item.type }} />
                        {/if}
                    </div>
                {/each}
            </div>
        {/each}

        {#if lyrics}
            <MaterialButton id="searchLyrics" style="width: 100%;padding: 8px 12px;border-radius: 0;justify-content: flex-start;font-weight: normal;" on:click={() => openLyricsSearch(query, createSongWithLyrics)}>
                <Icon id="web" size={0.9} />
                <span class="line"><T id="drawer.search_lyrics" index={0} /><b>{query}</b><T id="drawer.search_lyrics" index={1} /></span>
            </MaterialButton>
        {/if}

        {#if bible}
            <MaterialButton id="searchBible" style="width: 100%;padding: 8px 12px;border-radius: 0;justify-content: flex-start;font-weight: normal;" on:click={() => openBiblePage({ search: query })}>
                <Icon id="scripture" size={0.9} />
                <span class="line"><T id="drawer.search_bible" index={0} /><b>{query}</b><T id="drawer.search_bible" index={1} /></span>
            </MaterialButton>
        {/if}

        {#if online}
            <MaterialButton id="searchOnline" style="width: 100%;padding: 8px 12px;border-radius: 0;justify-content: flex-start;font-weight: normal;" on:click={searchOnline}>
                <Icon id="web" size={0.9} />
                <span class="line"><T id="drawer.search_online" index={0} /><b>{query}</b><T id="drawer.search_online" index={1} /></span>
            </MaterialButton>
        {/if}
    </div>
{/if}

<style>
    .alsoFound {
        flex-shrink: 0;
        width: 100%;
    }
    .alsoFound.room {
        padding-bottom: 60px;
    }

    .title {
        padding: 12px 14px 6px;
        font-weight: bold;
    }

    .header {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 24px;
        padding-inline-start: 12px;
        font-size: 0.9em;

        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .tab {
        font-weight: bold;
    }
    .count {
        opacity: 0.5;
    }

    .list {
        position: relative;
    }
    .item {
        position: absolute;
        width: 100%;
    }

    .name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        text-align: start;
    }
    .name :global(mark) {
        background: none;
        color: var(--secondary);
        font-weight: bold;
    }
    .kind {
        opacity: 0.6;
    }
    /* the plus button */
    .kind.canAdd {
        padding-inline-end: 34px;
    }

    .line {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: pre;
    }
</style>
