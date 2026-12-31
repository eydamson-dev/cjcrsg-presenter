<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte"
    import { activeEdit, activePopup, activeScripture, contextActive, customScriptureBooks, dictionary, drawerTabsData, guideActive, outLocked, outputs, scriptures, scriptureSettings, selected as dragged } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getNormalizedKey } from "../../utils/shortcuts"
    import { isTypingTarget } from "../../utils/shortcutsHelper"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { getDropWords } from "../helpers/templateDrop"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Loader from "../main/Loader.svelte"
    import { liveDropSubtitle } from "../present/liveBackground"
    import Center from "../system/Center.svelte"
    import DropArea from "../system/DropArea.svelte"
    import { isChatOpen } from "./chat/bibleChats"
    import { bibleSide, getChapterToFollow, getLiveRows, getRowToOpen, getSelectionToFollow, isSelectionLive, toggleHistory } from "./liveVerses"
    import { type BibleVerse, getCloseChapter, getSelectionName, openBibleId, openChapter, openedBible, reopenChapter, selectVerses } from "./openBible"
    import SelectionBar from "./SelectionBar.svelte"
    import { getLiveVerses, showVerses } from "./showVerses"
    import { fromReference, type LiveVerses, toReference, type VerseRef } from "./verseList"

    $: ({ id, books, book, chapter, verses, copyright, error } = $openedBible)
    const getBookName = (number: number | string | null | undefined, list: typeof books, custom: typeof $customScriptureBooks) => {
        const index = list.findIndex((a) => String(a.number) === String(number))
        return index < 0 ? "" : custom[id]?.[index] || list[index].name
    }
    $: bookName = getBookName(book, books, $customScriptureBooks)
    $: title = bookName ? `${bookName} ${chapter || ""}`.trim() : ""

    // beside the chat the chapters are out of view, so the one before and after is reached from here
    $: previousChapter = getCloseChapter($openedBible, -1)
    $: nextChapter = getCloseChapter($openedBible, 1)

    $: live = getLiveVerses($outputs)
    $: reference = $activeScripture.reference
    $: selected = fromReference(reference)
    $: rows = getLiveRows($openedBible, live, selected)

    // FOLLOW THE SCREEN

    let previousLive: LiveVerses | null = null
    $: liveKey = JSON.stringify(live)
    // the selection that is about to move along with the screen
    $: leaving = liveChanged(liveKey)
    function liveChanged(_key: string) {
        const next = getChapterToFollow(previousLive, live, $openedBible, selected)
        const verse = getSelectionToFollow(previousLive, live, selected)
        previousLive = live
        // after this update, so everything on the page gets the new chapter
        if (next || verse)
            queueMicrotask(async () => {
                if (verse) moveSelection(verse)
                // the verse on the screen can be another one than the first selected, which the new chapter opens at
                if (next && (await openChapter(next.book, next.chapter))) scrollToLive(liveKey)
            })
        return verse ? reference : null
    }

    function moveSelection(verse: VerseRef) {
        // two verses in one have an id of their own, which only the open chapter knows
        if (verses && String(verse.book) === String(book) && verse.chapter === chapter) selectVerses(String(verse.verse))
        else activeScripture.update((a) => ({ ...a, reference: toReference([verse])! }))
    }

    // SHOW

    $: selectedCount = reference?.verses.flat().length || 0
    $: canShowSelected = !!selectedCount && !isSelectionLive(selected, live, $drawerTabsData.scripture?.activeSubTab || "")
    $: selectionName = selectedCount ? `${getBookName(reference?.book, books, $customScriptureBooks)} ${getSelectionName(reference, $openedBible, $scriptureSettings.referenceDivider || ":")}` : ""
    $: showLabel = selectedCount === 1 ? translateText("bible.show_one", $dictionary, [selectionName]) : translateText("bible.show_selected", $dictionary, [String(selectedCount)])

    function showSelected() {
        if (canShowSelected && !$outLocked) showVerses(selected)
    }

    // clicked verses that are still loading
    let clicks = 0
    async function show(verse: BibleVerse) {
        if (book === null || chapter === null) return
        clicks++
        await showVerses([{ book, chapter, verse: verse.number }])
        await tick()
        clicks--
    }

    // not while a clicked verse is loading, or the button would flash
    $: hasShowButton = canShowSelected && !clicks && reference !== leaving

    // SELECT

    function mousedown(e: MouseEvent, verse: BibleVerse, isSelected: boolean) {
        if (e.button === 1) return

        // for the drag, the right-click menu and Ctrl + A
        dragged.set({ id: "scripture", data: [] })
        if (e.button === 2 && !isSelected) selectVerses(verse.id)
    }

    function click(e: MouseEvent & { currentTarget: HTMLElement }, verse: BibleVerse) {
        // Enter would show it again, also after Next
        e.currentTarget.blur()

        if (e.ctrlKey || e.metaKey || e.shiftKey) return selectVerses(verse.id, e)
        selectVerses(verse.id)
        show(verse)
    }

    // a drag takes all that is selected
    function dragstart(verse: BibleVerse, isSelected: boolean) {
        if (!isSelected) selectVerses(verse.id)
    }

    // no click follows these, and Enter would show the verse that was pressed
    function blur(e: Event & { currentTarget: HTMLElement }) {
        e.currentTarget.blur()
    }

    // KEYBOARD

    function keydown(e: KeyboardEvent) {
        if ((!e.ctrlKey && !e.metaKey) || e.defaultPrevented || $activePopup || $contextActive || $guideActive) return

        // a field in another part of the app, like the search at the bottom, or in the tools
        const target = e.target as Element
        if (isTypingTarget(target) && (!target.closest(".scripture") || target.closest(".editTools"))) return

        if (e.key === "Enter") {
            // also stops the press of a focused button
            e.preventDefault()
            if (!e.repeat) showSelected()
        } else if (!e.shiftKey && !e.altKey && getNormalizedKey(e) === "h") {
            e.preventDefault()
            toggleHistory()
        }
    }

    // SCROLL

    let listElem: HTMLElement | undefined

    // "Show selected" comes and goes above the list, and the verses should stay where they are under the mouse
    // (before the others below, which move the list on purpose)
    $: keepListStill(hasShowButton)
    async function keepListStill(_isShown: boolean) {
        const list = listElem
        if (!list) return
        // both from before the update
        const scrolled = list.scrollTop
        const top = list.getBoundingClientRect().top
        await tick()
        list.scrollTop = scrolled + list.getBoundingClientRect().top - top
    }

    // a new list of verses: something was opened or found
    $: if (listElem) scrollToOpened(verses)
    async function scrollToOpened(_verses: BibleVerse[] | null) {
        await tick()
        // not "listElem.scrollTop =": that counts as a change of listElem, and would run this again forever
        const list = listElem
        if (!list) return
        // each row is one element
        const elem = list.children[getRowToOpen(rows)] as HTMLElement | undefined
        list.scrollTop = elem ? getScrollTop(list, elem) : 0
    }

    $: scrollToLive(liveKey)
    async function scrollToLive(_key: string) {
        // don't move the list away from the mouse after clicking in it
        if (clicks) return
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

    // the arrow keys would move items that are still selected in an editor, and not show the next verse
    onMount(() => {
        if ($activeEdit.items.length) activeEdit.update((a) => ({ ...a, items: [] }))
    })
    onDestroy(() => bibleSide.set("verses"))
</script>

<svelte:window on:keydown={keydown} />

{#if $openBibleId}
    <div class="panel">
        {#if hasShowButton}
            <div class="showSelected">
                <MaterialButton variant="contained" style="width: 100%;padding: 8px 10px;gap: 14px;" disabled={$outLocked} on:click={showSelected}>
                    <span class="label">{showLabel}</span>
                    <span class="keys">Ctrl + Enter</span>
                </MaterialButton>
            </div>
        {/if}

        <div class="header">
            {#if $isChatOpen}
                <div class="chapterNav">
                    <MaterialButton style="flex-shrink: 0;padding: 6px;" title="bible.previous_chapter" disabled={!previousChapter} on:click={() => previousChapter && openChapter(previousChapter.book, previousChapter.chapter)}>
                        <Icon id="previous" size={1.2} />
                    </MaterialButton>
                    <span class="title" data-title={title}>{title}</span>
                    <MaterialButton style="flex-shrink: 0;padding: 6px;" title="bible.next_chapter" disabled={!nextChapter} on:click={() => nextChapter && openChapter(nextChapter.book, nextChapter.chapter)}>
                        <Icon id="next" size={1.2} />
                    </MaterialButton>
                </div>
            {:else}
                <span class="title" data-title={title}>{title}</span>
            {/if}
            <span class="hint">
                {#if live && live.screens.length > 1 && rows.some((row) => !row.heading && row.isLive)}
                    <T id="bible.screen" replace={[String(live.index + 1), String(live.screens.length)]} />
                {:else}
                    <T id="bible.click_verse" />
                {/if}
            </span>
        </div>

        <div class="liveList">
            <DropArea id="verses_live" {...getDropWords($dragged.id, "scripture", $liveDropSubtitle)} file>
                <div class="list context #scripture_verse" bind:this={listElem}>
                    {#if error}
                        <Center>
                            <p class="error"><T id={error === "missing" ? "error.bible" : $scriptures[id]?.api ? "error.bible_api" : "error.load"} /></p>
                            <MaterialButton variant="outlined" icon="refresh" style="margin-top: 14px;padding: 9px 18px;" on:click={reopenChapter}>
                                <T id="bible.try_again" />
                            </MaterialButton>
                        </Center>
                    {:else if !verses}
                        <div class="loading"><Loader /></div>
                    {:else if !verses.length}
                        <Center faded><T id="empty.general" /></Center>
                    {/if}

                    {#each rows as row}
                        {#if row.heading}
                            <p class="heading"><T id={row.heading === "next" ? "media.next" : "bible.then"} /></p>
                        {:else}
                            {@const { verse, isLive, isSelected } = row}
                            <button class="verse" class:isLive class:isSelected class:isMany={selectedCount > 1} draggable="true" on:mousedown={(e) => mousedown(e, verse, isSelected)} on:click={(e) => click(e, verse)} on:dragstart={() => dragstart(verse, isSelected)} on:dragend={blur} on:contextmenu={blur}>
                                <span class="number">{verse.id}</span>
                                <span class="text" dir="auto">{@html verse.html}</span>
                            </button>
                        {/if}
                    {/each}

                    {#if copyright && rows.length}
                        <p class="copyright">{copyright}</p>
                    {/if}
                </div>
            </DropArea>
        </div>

        <SelectionBar name={selectionName} count={selectedCount} />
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
    .chapterNav {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        max-width: 100%;
        margin-inline-start: -8px;
    }
    .chapterNav .title {
        min-width: 0;
        max-width: none;
    }
    /* on its own line when it does not fit beside the title, and on two in a narrow window */
    .hint {
        flex: 1 1 auto;
        min-width: 0;
        font-size: 0.85em;
        text-align: end;
        white-space: normal;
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
        user-select: none;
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
    /* shows that it belongs to the others that are selected */
    .verse.isLive.isSelected.isMany {
        outline: 2px solid white;
        outline-offset: -4px;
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

    .copyright {
        padding: 24px 30px 0;
        font-size: 0.8em;
        font-style: italic;
        text-align: center;
        white-space: normal;
        opacity: 0.5;
    }

    .error {
        padding: 0 20px;
        white-space: normal;
    }

    .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;

        /* a Bible on this computer opens right away */
        animation: appear 0.2s 0.3s both;
    }
    @keyframes appear {
        from {
            opacity: 0;
        }
    }
</style>
