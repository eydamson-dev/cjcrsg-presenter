<script lang="ts">
    import { drawerTabsData, scriptureHistory, scriptures } from "../../stores"
    import { formatBibleText } from "../drawer/bible/scripture"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getShortName } from "./bibles"
    import { bibleSide } from "./liveVerses"
    import { openBiblePage } from "./openBible"
    import { showVerses } from "./showVerses"
    import { fromReference } from "./verseList"

    // The verses that have been shown, over the books.

    type Entry = { tabId: string; id: string; version: string; book: number | string; chapter: number | string; verse: (number | string)[]; reference: string; text: string }

    // a Bible can have been removed
    $: entries = ($scriptureHistory as Entry[]).filter((a) => $scriptures[a.tabId] || $scriptures[a.id]).reverse()
    $: hasVersions = new Set(entries.map((a) => a.version)).size > 1

    const getReference = (entry: Entry) => ({ book: entry.book, chapters: [entry.chapter], verses: [entry.verse] })

    function openEntry(entry: Entry) {
        const tab = $scriptures[entry.tabId] ? entry.tabId : entry.id
        if (tab !== $drawerTabsData.scripture?.activeSubTab) setDrawerTabData("scripture", tab)
        openBiblePage({ reference: getReference(entry) })
    }
</script>

<div class="history">
    <div class="header">
        <span class="title"><T id="popup.history" /></span>
        <MaterialButton style="padding: 4px 8px;margin-inline-start: auto;" icon="back" white on:click={() => bibleSide.set("verses")}>
            <T id="actions.back" />
        </MaterialButton>
    </div>

    <div class="list">
        {#each entries as entry}
            <!-- a double click shows it, so nothing is shown by mistake -->
            <button class="entry" on:click={() => openEntry(entry)} on:dblclick={() => showVerses(fromReference(getReference(entry)))}>
                <span class="reference">
                    {entry.reference}
                    {#if hasVersions && entry.version}<span class="version">{getShortName(entry.version)}</span>{/if}
                </span>
                <span class="text" dir="auto">{@html formatBibleText(entry.text || "", true)}</span>
            </button>
        {:else}
            <p class="empty"><T id="empty.general" /></p>
        {/each}
    </div>
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 6px 4px 12px;
    }
    .title {
        font-size: 0.95em;
        font-weight: 600;
    }

    .list {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;

        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 4px 10px 30px;
    }

    .entry {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 2px;
        width: 100%;
        padding: 6px 10px;

        font: inherit;
        font-size: 0.95em;
        line-height: 1.3;
        text-align: start;
        color: inherit;
        background-color: var(--primary-darker);
        border: none;
        border-radius: 4px;
        cursor: pointer;
        user-select: none;
    }
    .entry:hover {
        background-color: var(--hover);
    }

    .reference {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-weight: bold;
    }
    .version {
        font-size: 0.85em;
        opacity: 0.7;
    }

    .text {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
        white-space: normal;
        overflow-wrap: anywhere;
        opacity: 0.8;
    }
    .text :global(.wj) {
        color: #ff5050;
    }
    .text :global(.xt) {
        display: none;
    }
    .text :global(.uncertain) {
        opacity: 0.7;
        font-size: 0.8em;
        font-style: italic;
    }
    .text :global(.undertitle) {
        display: block;
        font-weight: 600;
    }

    .empty {
        padding: 20px 14px;
        white-space: normal;
        text-align: center;
        opacity: 0.6;
    }
</style>
