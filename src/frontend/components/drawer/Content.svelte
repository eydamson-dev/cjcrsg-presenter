<script lang="ts">
    import { activeProfile, activeTagFilter, audioFolders, audioPlaylists, categories, drawer, drawerTabsData, effectsLibrary, media, mediaFolders, overlays, sortedShowsList, special } from "../../stores"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getOpenCategory, getOpenKind } from "../library/openKind"
    import { alsoFound, searchOtherTabs } from "./alsoFound"
    import AlsoFound from "./AlsoFound.svelte"
    import Audio from "./audio/Audio.svelte"
    import Scripture from "./bible/Scripture.svelte"
    import Calendar from "./calendar/Calendar.svelte"
    import Media from "./media/Media.svelte"
    import Actions from "./pages/Actions.svelte"
    import Interactions from "./pages/Interactions.svelte"
    import OBS from "./pages/OBS.svelte"
    import Overlays from "./pages/Overlays.svelte"
    import Scenes from "./pages/Scenes.svelte"
    import Shows from "./pages/Shows.svelte"
    import Templates from "./pages/Templates.svelte"
    import Variables from "./pages/Variables.svelte"
    import Timers from "./timers/Timers.svelte"

    export let id: string
    export let searchValue: string
    export let firstMatch: null | string
    $: subTab = $drawerTabsData[id]?.activeSubTab || null
    // songs and presentations have their own categories
    $: active = id === "shows" ? getOpenCategory($special, subTab, $categories) : subTab
    $: openKind = getOpenKind($special)

    // search active warning
    let searchTab: string | null = null
    $: if (searchValue) updateTab()
    function updateTab() {
        searchTab = id + active
    }

    // what the search finds in the other tabs
    $: isClosed = $drawer.height <= 40
    // the media store changes all the time, only the favorites matter
    $: favorites = Object.entries($media)
        .filter(([_, data]) => data.favourite === true)
        .map(([path, data]) => `${path}_${!!data.audio}`)
        .join("|")
    $: if (!isClosed && [openKind, $drawerTabsData, $sortedShowsList, $activeTagFilter, $overlays, $mediaFolders, $audioFolders, favorites, $effectsLibrary, $audioPlaylists, $activeProfile]) searchOtherTabs(id, searchValue)
    // lists have it at the end, for the rest it's below
    $: folder = id === "media" ? $mediaFolders[active || ""] : $audioFolders[active || ""]
    $: isList = id === "shows" || (id === "overlays" && active !== "effects") || (["media", "audio"].includes(id) && (!active || active === "all" || active === "favourites" || !!folder))

    let streams: MediaStream[] = []
    $: if (id !== "media" || active) stopStreams()

    function stopStreams() {
        streams.forEach((stream) => {
            stream.getTracks().forEach((track) => {
                track.enabled = false
                track.stop()
            })
        })
    }
</script>

<div class="main">
    {#if searchValue && active !== "all" && searchTab !== id + active && id !== "scripture"}
        <div class="warning">
            <p style="padding: 6px 8px;"><T id="main.search_active" />: <span style="color: var(--secondary);font-weight: bold;">{searchValue}</span></p>
            <MaterialButton icon="close" style="padding: 6px 16px;" on:click={() => (searchValue = "")}>
                <p><T id="clear.search" /></p>
            </MaterialButton>
        </div>
    {/if}

    <div class="tab">
        {#if id === "shows"}
            <Shows {active} {searchValue} bind:firstMatch />
        {:else if id === "media"}
            <Media {active} {searchValue} bind:streams />
        {:else if id === "audio"}
            <Audio {active} {searchValue} />
        {:else if id === "overlays"}
            <Overlays {active} {searchValue} />
        {:else if id === "templates"}
            <Templates {active} {searchValue} />
        {:else if id === "scripture"}
            <Scripture {active} bind:searchValue />
        {:else if id === "calendar"}
            <Calendar {active} {searchValue} />
        {:else if id === "functions"}
            {#if active === "actions"}
                <Actions {searchValue} />
            {:else if active === "timer"}
                <Timers {searchValue} />
            {:else if active === "variables"}
                <Variables {searchValue} />
            {:else if active === "scenes"}
                <Scenes {searchValue} />
            {:else if active === "interactions"}
                <Interactions {searchValue} />
            {:else if active === "obs"}
                <OBS {searchValue} />
            {/if}
        {/if}
    </div>

    {#if !isList && ($alsoFound.groups.length || $alsoFound.bible || $alsoFound.online)}
        <div class="below">
            <AlsoFound />
        </div>
    {/if}
</div>

<style>
    .main,
    .tab {
        position: relative;

        overflow-y: auto;

        display: flex;
        flex-direction: column;
        flex: 1;

        background-color: var(--primary-darker);
    }

    .below {
        flex-shrink: 0;
        max-height: 45%;
        overflow-y: auto;
        border-top: 1px solid var(--primary-lighter);
    }

    .warning {
        display: flex;
        justify-content: space-between;
        background-color: var(--primary-darkest);
    }
</style>
