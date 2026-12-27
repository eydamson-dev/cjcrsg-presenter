<script lang="ts">
    // search, read and pick lyrics; what happens with them is up to the parent
    import { createEventDispatcher, onMount, tick } from "svelte"
    import type { LyricSearchResult } from "../../../types/Main"
    import { special } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import Loader from "../main/Loader.svelte"
    import { fetchLyrics, getPreviewLines, searchSongs, type FoundLyrics } from "./lyricsSearch"

    export let title = ""

    const dispatch = createEventDispatcher<{ use: FoundLyrics }>()

    let query = title
    let songs: LyricSearchResult[] | null = null
    let searching = false

    let picked: LyricSearchResult | null = null
    let found: FoundLyrics | null = null
    let loading = false
    $: lines = found ? getPreviewLines(found.lyrics) : []

    // only the answer to the latest request is used
    let searchId = 0
    let wordsId = 0

    async function search() {
        if (!query.trim()) return

        const id = ++searchId
        searching = true
        songs = null
        const result = await searchSongs(query.trim(), $special.blockedArtists || [])
        if (id !== searchId) return

        songs = result
        searching = false
    }

    let list: HTMLElement | undefined
    let scrollPosition = 0
    let openedRow: HTMLElement | null = null
    async function open(song: LyricSearchResult, row: HTMLElement) {
        scrollPosition = list?.scrollTop || 0
        openedRow = row
        picked = song
        found = null
        loading = true

        const id = ++wordsId
        const result = await fetchLyrics(song)
        if (id !== wordsId) return

        found = result
        loading = false
    }

    async function back() {
        wordsId++
        picked = null

        await tick()
        if (list) list.scrollTop = scrollPosition
        openedRow?.focus({ preventScroll: true })
    }

    function clickRow(e: MouseEvent, song: LyricSearchResult) {
        if ((e.target as HTMLElement).closest("button")) return
        open(song, e.currentTarget as HTMLElement)
    }

    function keyRow(e: KeyboardEvent, song: LyricSearchResult) {
        if (e.key !== "Enter" || e.target !== e.currentTarget) return
        e.preventDefault()
        open(song, e.currentTarget as HTMLElement)
    }

    function toggleBlocked(artist: string) {
        special.update((a) => {
            const blocked = a.blockedArtists || []
            a.blockedArtists = blocked.includes(artist) ? blocked.filter((name) => name !== artist) : [...blocked, artist]
            return a
        })
    }

    let element: HTMLElement
    onMount(() => {
        element.querySelector("input")?.focus()
        search()
    })
</script>

<div class="lyricsSearch" bind:this={element}>
    {#if picked}
        <div class="songTitle">{picked.title}</div>
        <div class="details">{[picked.artist, picked.source].filter(Boolean).join(" · ")}</div>

        {#if loading}
            <div class="words center"><Loader /></div>
        {:else if found}
            <div class="words">
                {#each lines as line}
                    <div class="line" class:partName={line.isPartName}>{line.text}</div>
                {/each}
            </div>
        {:else}
            <div class="message"><T id="lyrics_search.no_words" /></div>
        {/if}

        <div class="buttons">
            <MaterialButton variant="outlined" on:click={back}>‹ <T id="lyrics_search.back" /></MaterialButton>
            {#if found}
                <MaterialButton variant="contained" style="margin-inline-start: auto;" on:click={() => found && dispatch("use", found)}>
                    <T id="lyrics_search.use" />
                </MaterialButton>
            {/if}
        </div>
    {/if}

    <!-- kept while a song is read, so "Back" shows the same list -->
    <div class:hidden={!!picked}>
        <div class="searchRow">
            <div class="field">
                <span class="fieldIcon"><Icon id="search" size={0.9} white /></span>
                <MaterialTextInput label="" noLabel placeholder={translateText("lyrics_search.placeholder")} bind:value={query} on:keydown={(e) => e.key === "Enter" && search()} />
            </div>
            <MaterialButton variant="contained" disabled={!query.trim()} on:click={search}>
                <T id="main.search" />
            </MaterialButton>
        </div>

        {#if searching}
            <div class="loading"><Loader /></div>
        {:else if songs && !songs.length}
            <div class="message"><T id="lyrics_search.nothing_found" /></div>
        {:else if songs}
            <div class="tip"><T id="lyrics_search.press_tip" /></div>

            <div class="list" bind:this={list}>
                <table class="results">
                    <thead>
                        <tr>
                            <th class="song"><T id="show.song" /></th>
                            <th class="artist"><T id="show.artist" /></th>
                            <th class="source"><T id="show.source" /></th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each songs as song}
                            {@const blocked = ($special.blockedArtists || []).includes(song.artist)}
                            <tr class="result" tabindex="0" on:click={(e) => clickRow(e, song)} on:keydown={(e) => keyRow(e, song)}>
                                <td class="name">{song.title}</td>
                                <td>
                                    <div class="artistCell">
                                        <span class="artistName" class:blocked>{song.artist}</span>
                                        {#if song.artist && song.source !== "Hymnary"}
                                            <button type="button" class="block" class:blocked data-title={translateText(blocked ? "actions.undo" : "create_show.block")} on:click={() => toggleBlocked(song.artist)}>
                                                <Icon id={blocked ? "undo" : "block"} size={0.8} white />
                                            </button>
                                        {/if}
                                    </div>
                                </td>
                                <td>{song.source}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {:else}
            <div class="tip"><T id="lyrics_search.type_tip" /></div>
        {/if}
    </div>
</div>

<style>
    .lyricsSearch {
        width: min(660px, calc(100vw - 90px));
        /* the window can be wider than that */
        min-width: 100%;
    }
    .hidden {
        display: none;
    }

    .searchRow {
        display: flex;
        gap: 8px;
    }
    .field {
        position: relative;
        flex: 1;
    }
    .fieldIcon {
        position: absolute;
        inset-inline-start: 10px;
        top: 50%;
        transform: translateY(-50%);
        z-index: 2;
        display: flex;
        pointer-events: none;
    }
    /* stronger than the styles of the field itself */
    .field :global(.textfield.noLabel) {
        height: 100%;
    }
    .field :global(.textfield.noLabel input.input.edit) {
        height: 100%;
        padding-inline-start: 2.2rem;
    }

    .tip {
        margin-top: 12px;
        font-size: 0.85em;
        opacity: 0.7;
    }
    .message {
        margin: 20px 0 6px;
        text-align: center;
    }
    .loading {
        display: flex;
        justify-content: center;
        padding: 30px 0 10px;
    }

    /* only the list and the words scroll, so the buttons stay in view in a small window */
    .list {
        margin-top: 12px;
        max-height: min(420px, calc(100vh - 280px));
        overflow-y: auto;
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        background-color: var(--primary-darker);
    }
    .results {
        width: 100%;
        table-layout: fixed;
        border-spacing: 0;
        font-size: 0.85em;
    }
    .results th {
        position: sticky;
        top: 0;
        z-index: 1;
        text-align: start;
        padding: 5px 10px;
        background-color: var(--primary-darkest);
    }
    /* the song column gets the rest */
    .artist {
        width: 27%;
    }
    .source {
        width: 9.5em;
    }
    .results td {
        padding: 5px 10px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .result:nth-child(odd) {
        background-color: var(--hover);
    }
    .result:hover,
    .result:focus {
        background-color: var(--focus);
        cursor: pointer;
    }
    .result:focus-visible {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }
    .name {
        font-weight: 600;
        color: var(--secondary);
    }
    .artistCell {
        display: flex;
        align-items: center;
        gap: 5px;
    }
    .artistName {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .artistName.blocked {
        text-decoration: line-through;
    }
    .block {
        display: flex;
        padding: 0 2px;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
        opacity: 0;
    }
    .result:hover .block,
    .result:focus-within .block,
    .block.blocked {
        opacity: 0.5;
    }
    .result .block:hover,
    .result .block:focus-visible {
        opacity: 1;
    }

    .songTitle {
        font-weight: bold;
    }
    .details {
        font-size: 0.85em;
        opacity: 0.7;
    }
    .words {
        margin-top: 10px;
        height: min(420px, calc(100vh - 300px));
        overflow-y: auto;
        padding: 12px 18px;
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        background-color: var(--primary-darkest);
    }
    .words.center {
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .line {
        min-height: 1.3em;
        line-height: 1.3em;
        white-space: pre-wrap;
    }
    .line.partName {
        font-size: 0.9em;
        font-weight: bold;
        color: var(--secondary);
    }
    .buttons {
        display: flex;
        margin-top: 14px;
    }
</style>
