<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte"
    import { activeEdit, activePopup, activeScripture, contextActive, customScriptureBooks, dictionary, drawerTabsData, guideActive, outLocked, outputs, scriptureHistory, scriptures, scriptureSettings } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getNormalizedKey } from "../../utils/shortcuts"
    import { isTypingTarget } from "../../utils/shortcutsHelper"
    import { formatBibleText } from "../drawer/bible/scripture"
    import ScriptureInfo from "../drawer/info/ScriptureInfo.svelte"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { liveDropSubtitle } from "../present/liveBackground"
    import DropArea from "../system/DropArea.svelte"
    import { getShortName } from "./bibles"
    import { bibleSide, getChapterToFollow, getLiveRows, isSelectionLive, toggleHistory } from "./liveVerses"
    import { type BibleVerse, getSelectionName, openBibleId, openBiblePage, openChapter, openedBible } from "./openBible"
    import { getLiveVerses, showVerses } from "./showVerses"
    import { fromReference, type LiveVerses } from "./verseList"

    $: ({ id, books, book, chapter, verses } = $openedBible)
    const getBookName = (number: number | string | null | undefined, list: typeof books, custom: typeof $customScriptureBooks) => {
        const index = list.findIndex((a) => String(a.number) === String(number))
        return index < 0 ? "" : custom[id]?.[index] || list[index].name
    }
    $: bookName = getBookName(book, books, $customScriptureBooks)
    $: title = bookName ? `${bookName} ${chapter || ""}`.trim() : ""

    $: live = getLiveVerses($outputs)
    $: reference = $activeScripture.reference
    $: selected = fromReference(reference)
    $: rows = getLiveRows($openedBible, live, selected)

    // SHOW

    $: selectedCount = reference?.verses.flat().length || 0
    $: canShowSelected = !!selectedCount && !isSelectionLive(selected, live, $drawerTabsData.scripture?.activeSubTab || "")
    $: selectionName = selectedCount === 1 ? `${getBookName(reference?.book, books, $customScriptureBooks)} ${getSelectionName(reference, $openedBible, $scriptureSettings.referenceDivider || ":")}` : ""
    $: showLabel = selectedCount === 1 ? translateText("bible.show_one", $dictionary, [selectionName]) : translateText("bible.show_selected", $dictionary, [String(selectedCount)])

    function showSelected() {
        if (canShowSelected && !$outLocked) showVerses(selected)
    }

    // don't move the list away from the mouse after clicking in it
    let isClicked = false
    async function show(verse: BibleVerse) {
        if (book === null || chapter === null) return
        isClicked = true
        await showVerses([{ book, chapter, verse: verse.number }])
        await tick()
        isClicked = false
    }

    // KEYBOARD

    function keydown(e: KeyboardEvent) {
        if ((!e.ctrlKey && !e.metaKey) || e.defaultPrevented || $activePopup || $contextActive || $guideActive) return

        // a field in another part of the app, like the search at the bottom
        const target = e.target as Element
        if (isTypingTarget(target) && !target.closest(".scripture")) return

        if (e.key === "Enter") {
            // also stops the press of a focused button
            e.preventDefault()
            if (!e.repeat) showSelected()
        } else if (!e.shiftKey && !e.altKey && getNormalizedKey(e) === "h") {
            e.preventDefault()
            toggleHistory()
        }
    }

    // FOLLOW THE SCREEN

    let previousLive: LiveVerses | null = null
    $: liveKey = JSON.stringify(live)
    $: liveChanged(liveKey)
    function liveChanged(_key: string) {
        const next = getChapterToFollow(previousLive, live, $openedBible, selected)
        previousLive = live
        // after this update, so everything on the page gets the new chapter
        if (next) queueMicrotask(() => openChapter(next.book, next.chapter))
    }

    let listElem: HTMLElement | undefined
    $: chapterKey = `${id} ${book} ${chapter} ${!!verses}`
    $: if (listElem) scrollToOpened(chapterKey)
    async function scrollToOpened(_key: string) {
        await tick()
        // not "listElem.scrollTop =": that counts as a change of listElem, and would run this again forever
        const list = listElem
        if (!list) return
        const elem = list.querySelector<HTMLElement>(".isLive") || list.querySelector<HTMLElement>(".isSelected")
        list.scrollTop = elem ? getScrollTop(list, elem) : 0
    }

    $: scrollToLive(liveKey)
    async function scrollToLive(_key: string) {
        if (isClicked) return
        await tick()
        const elem = listElem?.querySelector<HTMLElement>(".isLive")
        if (!listElem || !elem) return

        // keep some of the next verses visible
        const isSplit = (live?.screens.length || 0) > 1
        const top = elem.offsetTop - listElem.scrollTop
        if (!isSplit && top >= 0 && top + elem.offsetHeight * 1.5 <= listElem.clientHeight) return
        listElem.scrollTo({ top: getScrollTop(listElem, elem), behavior: "smooth" })
    }

    // the other screens are listed below, so these start at the top
    function getScrollTop(list: HTMLElement, elem: HTMLElement) {
        return elem.offsetTop - ((live?.screens.length || 0) > 1 ? 4 : list.clientHeight / 4)
    }

    // HISTORY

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

    // the arrow keys would move items that are still selected in an editor, and not show the next verse
    onMount(() => {
        if ($activeEdit.items.length) activeEdit.update((a) => ({ ...a, items: [] }))
    })
    onDestroy(() => bibleSide.set("verses"))
</script>

<svelte:window on:keydown={keydown} />

{#if $openBibleId}
    <div class="panel">
        {#if canShowSelected}
            <div class="showSelected">
                <MaterialButton variant="contained" style="width: 100%;padding: 8px 10px;gap: 14px;" disabled={$outLocked} on:click={showSelected}>
                    <span class="label">{showLabel}</span>
                    <span class="keys">Ctrl + Enter</span>
                </MaterialButton>
            </div>
        {/if}

        <div class="header">
            {#if $bibleSide === "verses"}
                <span class="title" data-title={title}>{title}</span>
                <span class="hint">
                    {#if live && live.screens.length > 1 && rows.some((row) => !row.heading && row.isLive)}
                        <T id="bible.screen" replace={[String(live.index + 1), String(live.screens.length)]} />
                    {:else}
                        <T id="bible.click_verse" />
                    {/if}
                </span>
                <MaterialButton style="padding: 4px 8px;" icon="options" white on:click={() => bibleSide.set("options")}>
                    <T id="edit.options" />
                </MaterialButton>
            {:else}
                <span class="title"><T id={$bibleSide === "history" ? "popup.history" : "edit.options"} /></span>
                <MaterialButton style="padding: 4px 8px;margin-inline-start: auto;" icon="back" white on:click={() => bibleSide.set("verses")}>
                    <T id="actions.back" />
                </MaterialButton>
            {/if}
        </div>

        {#if $bibleSide === "verses"}
            <div class="liveList">
                <DropArea id="background_live" title="present.drop_background" subtitle={$liveDropSubtitle} file>
                    <div class="list" bind:this={listElem}>
                        {#each rows as row}
                            {#if row.heading}
                                <p class="heading"><T id={row.heading === "next" ? "media.next" : "bible.then"} /></p>
                            {:else}
                                <button
                                    class="verse"
                                    class:isLive={row.isLive}
                                    class:isSelected={row.isSelected}
                                    on:click={(e) => {
                                        // Enter would show it again, also after Next
                                        e.currentTarget.blur()
                                        if (!row.heading) show(row.verse)
                                    }}
                                >
                                    <span class="number">{row.verse.id}</span>
                                    <span class="text" dir="auto">{@html row.verse.html}</span>
                                </button>
                            {/if}
                        {/each}
                    </div>
                </DropArea>
            </div>
        {:else if $bibleSide === "history"}
            <div class="list">
                {#each entries as entry}
                    <!-- a double click shows it, so nothing is shown by mistake -->
                    <button class="verse entry" on:click={() => openEntry(entry)} on:dblclick={() => showVerses(fromReference(getReference(entry)))}>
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
        {/if}

        <!-- always there: it also picks the template for two Bibles together -->
        <div class="options" class:isHidden={$bibleSide !== "options"}>
            <ScriptureInfo onBiblePage />
        </div>
    </div>
{/if}

<style>
    .panel {
        --live: #d92f3f;

        flex: 1;
        min-height: 0;

        display: flex;
        flex-direction: column;

        border-top: 1px solid var(--primary-lighter);
    }

    .showSelected {
        padding: 8px 10px 0;
    }
    .label {
        font-weight: bold;
    }
    .keys {
        flex-shrink: 0;
        padding: 0 8px;
        font-size: 0.8em;
        border: 1px solid currentColor;
        border-radius: 4px;
    }

    .header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 10px;

        padding: 6px 6px 4px 12px;
    }
    .title {
        max-width: 60%;
        font-size: 0.95em;
        font-weight: 600;

        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .hint {
        flex: 1;
        font-size: 0.85em;
        text-align: end;
        white-space: nowrap;
        opacity: 0.8;
    }

    .list {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: hidden auto;

        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 4px 10px 30px;
    }

    /* the list scrolls inside of the drop area */
    .liveList {
        flex: 1;
        min-height: 0;
    }
    .liveList :global(.droparea > .ParentBlock) {
        display: block;
        height: 100%;
    }
    .liveList .list {
        height: 100%;
    }

    .verse {
        display: flex;
        flex-shrink: 0;
        gap: 10px;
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
    }
    .verse:hover {
        background-color: var(--primary-darkest);
    }
    .verse.isSelected {
        background-color: color-mix(in srgb, var(--secondary) 20%, transparent);
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }
    .verse.isLive {
        color: white;
        font-weight: bold;
        background-color: var(--live);
        outline: none;
    }

    .number {
        flex-shrink: 0;
        min-width: 22px;
        color: var(--secondary);
        font-weight: bold;
        white-space: nowrap;
    }
    .isLive .number {
        color: white;
    }
    .text {
        flex: 1;
        min-width: 0;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    .text :global(.wj) {
        color: #ff5050;
    }
    .isLive .text :global(.wj) {
        color: white;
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

    .heading {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.8em;
        opacity: 0.8;
    }
    .heading::after {
        content: "";
        flex: 1;
        border-top: 1px dashed currentColor;
        opacity: 0.4;
    }

    .entry {
        flex-direction: column;
        gap: 2px;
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
    .entry .text {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
        opacity: 0.8;
    }

    .empty {
        padding: 20px 14px;
        white-space: normal;
        text-align: center;
        opacity: 0.6;
    }

    .options {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
    }
    .options.isHidden {
        display: none;
    }
</style>
