<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import { defaultBibleBookNames } from "../../converters/bebliaBible"
    import { activePopup, activeScripture, activeTriggerFunction, customScriptureBooks, dictionary, drawerTabsData, scriptures, scriptureSettings, selected } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import EmptyDrawer from "../drawer/EmptyDrawer.svelte"
    import { getVerseIdParts } from "../drawer/bible/scripture"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { getDropWords } from "../helpers/templateDrop"
    import IconSwitch from "../inputs/IconSwitch.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Loader from "../main/Loader.svelte"
    import { canAddToService } from "../service/openService"
    import Center from "../system/Center.svelte"
    import DropArea from "../system/DropArea.svelte"
    import BibleBackground from "./BibleBackground.svelte"
    import BibleRow from "./BibleRow.svelte"
    import BibleSearch from "./BibleSearch.svelte"
    import BibleTools from "./BibleTools.svelte"
    import BibleChat from "./chat/BibleChat.svelte"
    import { isChatOpen } from "./chat/bibleChats"
    import { isChapterList, switchChapterView } from "./chapterView"
    import { addVersesToService, clearSelection, getCloseChapter, getSelectionName, openBibleId, openChapter, openedBible, openSelection, reopenChapter, selectChapter } from "./openBible"
    import VerseList from "./VerseList.svelte"

    selected.set({ id: "scripture", data: [] })

    let isOpened = false
    $: openBible($openBibleId)
    function openBible(id: string) {
        if (!id) return
        // another Bible stays at the same chapter
        if (isOpened) openChapter($openedBible.book, $openedBible.chapter)
        else openSelection()
        isOpened = true
    }

    $: ({ id, books, book, chapters, chapter, verses, copyright, error } = $openedBible)
    $: bookNames = books.map((a, i) => $customScriptureBooks[id]?.[i] || a.name)
    $: newTestament = books.findIndex((a) => a.category === "gospels")
    $: canRename = !$scriptures[id]?.api && !$scriptures[$drawerTabsData.scripture?.activeSubTab || ""]?.collection
    const defaultNames: string[] = Object.values(defaultBibleBookNames)

    const isSame = (a: number | string | null | undefined, b: number | string | null | undefined) => String(a) === String(b)

    // SELECTION

    $: reference = $activeScripture.reference
    $: selectedInChapter = reference && isSame(reference.book, book) ? reference.verses[reference.chapters.findIndex((a) => isSame(a, chapter))] || [] : []
    $: selectedNumbers = new Set(selectedInChapter.map((a) => getVerseIdParts(a).id))
    $: selectedCount = reference?.verses.flat().length || 0
    $: selectedBook = bookNames[books.findIndex((a) => isSame(a.number, reference?.book))] || ""
    $: selectionName = selectedCount ? `${selectedBook} ${getSelectionName(reference, $openedBible, $scriptureSettings.referenceDivider || ":")}` : ""

    $: if ($activeTriggerFunction === "scripture_selectAll") selectChapter()

    async function openChapterMenu(number: number) {
        selected.set({ id: "scripture", data: [] })
        // "Add to service" should not add other verses while this is loading
        clearSelection()
        if (await openChapter(book, number)) selectChapter()
    }

    // TOOLS

    // another chapter, or a picture that is dropped, leaves it open
    let tab = "verses"

    // CHAPTERS, BESIDE THE CHAT

    $: chapterName = `${bookNames[books.findIndex((a) => isSame(a.number, book))] || ""} ${chapter || ""}`.trim()
    $: previousChapter = getCloseChapter($openedBible, -1)
    $: nextChapter = getCloseChapter($openedBible, 1)

    // ADD

    // long enough to see it, and to not add it again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null
    async function add() {
        if (isAdded || !(await addVersesToService())) return
        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)
    }
    onDestroy(() => {
        if (addedTimeout) clearTimeout(addedTimeout)
    })

    // SCROLL

    let booksElem: HTMLElement | undefined
    let chaptersElem: HTMLElement | undefined
    $: scrollToOpen(booksElem, books, book)
    $: scrollToOpen(chaptersElem, chapters, chapter, $isChapterList)
    async function scrollToOpen(list: HTMLElement | undefined, _items: any[], _open: number | string | null, _isList?: boolean) {
        await tick()
        const elem = list?.querySelector<HTMLElement>(".isOpen")
        if (!list || !elem) return

        const top = elem.offsetTop - list.scrollTop
        if (top < 0 || top + elem.offsetHeight > list.clientHeight) list.scrollTop = elem.offsetTop - list.clientHeight / 2
    }
</script>

<!-- scripture is for focusedArea -->
<div class="page scripture">
    {#if !$openBibleId}
        <EmptyDrawer title="scripture.empty" tip="scripture.empty_tip" button="scripture.add_bible" disabled={getAccess("scripture").global === "read"} on:click={() => activePopup.set("import_scripture")} />
    {:else}
        <BibleTools bind:tab />

        <!-- the list of all Bibles lies over this -->
        <div class="reader">
            <BibleRow />

            <!-- the results of the search lie over all of this -->
            <div class="searched">
                <BibleSearch />

                <div class="columns">
                    {#if $isChatOpen}
                        <div class="chat"><BibleChat /></div>
                    {:else if books.length}
                        <div class="books" bind:this={booksElem}>
                            {#each books as item, i}
                                {#if i === newTestament && i > 0}
                                    <p class="testament"><T id="bible.new_testament" /></p>
                                {/if}
                                <button id={item.number.toString()} class="book {canRename && defaultNames.includes(item.name) ? 'context #bible_book_local' : ''}" class:isOpen={isSame(item.number, book)} style="border-inline-start-color: {item.color || 'transparent'};" on:click={() => openChapter(item.number)}>
                                    {bookNames[i]}
                                </button>
                            {/each}
                        </div>

                        <div class="chapterColumn" class:isList={$isChapterList}>
                            <div class="switchHead">
                                <IconSwitch id="switchChapters" isOn={$isChapterList} title="bible.switch_chapters" iconOff="dots" iconOn="lines" on:click={switchChapterView} />
                            </div>

                            <div class="chapterList context #scripture_chapter" bind:this={chaptersElem}>
                                {#each chapters as number}
                                    <button class="chapter" class:isOpen={number === chapter} on:click={() => openChapter(book, number)} on:contextmenu={() => openChapterMenu(number)}>{number}</button>
                                {/each}
                            </div>
                        </div>
                    {/if}

                    <div class="text">
                        {#if $isChatOpen}
                            <div class="chapterHead">
                                <MaterialButton style="flex-shrink: 0;padding: 6px;" title="bible.previous_chapter" disabled={!previousChapter} on:click={() => previousChapter && openChapter(previousChapter.book, previousChapter.chapter)}>
                                    <Icon id="previous" size={1.2} />
                                </MaterialButton>
                                <span class="chapterName" data-title={chapterName}>{chapterName}</span>
                                <MaterialButton style="flex-shrink: 0;padding: 6px;" title="bible.next_chapter" disabled={!nextChapter} on:click={() => nextChapter && openChapter(nextChapter.book, nextChapter.chapter)}>
                                    <Icon id="next" size={1.2} />
                                </MaterialButton>
                            </div>
                        {/if}

                        <div class="chapterText">
                            <DropArea id="item" {...getDropWords($selected.id, "scripture")} file>
                                {#if tab !== "verses" && !error}
                                    <BibleBackground verse={(verses?.find((a) => selectedNumbers.has(a.number)) || verses?.[0])?.number} withNotes={tab === "text"} />
                                {:else if error}
                                    <Center>
                                        <p class="error"><T id={error === "missing" ? "error.bible" : $scriptures[id]?.api ? "error.bible_api" : "error.load"} /></p>
                                        <MaterialButton variant="outlined" icon="refresh" style="margin-top: 14px;padding: 9px 18px;" on:click={reopenChapter}>
                                            <T id="bible.try_again" />
                                        </MaterialButton>
                                    </Center>
                                {:else if !verses}
                                    <div class="loading"><Loader /></div>
                                {:else if verses.length}
                                    <VerseList {verses} {selectedNumbers} {copyright} />
                                {:else}
                                    <Center faded><T id="empty.general" /></Center>
                                {/if}
                            </DropArea>
                        </div>
                    </div>
                </div>

                <div class="bar">
                    <span class="reference" data-title={selectionName}>{selectionName}</span>
                    {#if selectedCount > 1}
                        <button class="clear" on:click={clearSelection}><T id="clear.general" /></button>
                    {/if}

                    <!-- a button that is off has no title -->
                    <span class="add" data-title={translateText($canAddToService ? "context.addToProject [Ctrl+N]" : "bible.no_service", $dictionary)}>
                        <MaterialButton variant="contained" style="padding: 6px 16px;min-height: 33px;" disabled={!selectedCount || !$canAddToService} on:click={add}>
                            <Icon id={isAdded ? "check" : "add"} white />
                            <T id="context.addToProject" />
                        </MaterialButton>
                    </span>
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    .page {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    /* the tools give way first, down to one row */
    .reader {
        position: relative;
        display: flex;
        flex: 1 1 262px;
        flex-direction: column;
        min-height: 0;
    }

    .searched {
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        min-height: 0;
    }

    .columns {
        display: flex;
        flex: 1;
        min-height: 0;
    }

    .books,
    .chapterList {
        position: relative;
        overflow: hidden auto;
    }
    /* short of room, the chapters give way first, then the books, then the verses */
    .books,
    .chapterColumn {
        min-width: 126px;
        border-inline-end: 2px solid var(--primary-lighter);
    }
    .books {
        flex-shrink: 1000;
        width: 158px;
    }

    .chapterColumn {
        display: flex;
        flex-shrink: 1000000;
        flex-direction: column;
        width: 226px;
    }
    /* the switch starts at the same place in both looks, so it does not move when pressed */
    .switchHead {
        display: flex;
        align-items: center;
        flex-shrink: 0;

        height: 42px;
        padding-inline-start: 10px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .chapterList {
        display: grid;
        flex: 1;
        /* as many in a row as there is room for: four, three or two */
        grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
        grid-auto-rows: 44px;
        align-content: start;
        gap: 5px;

        min-height: 0;
        padding: 8px;
    }
    .chapterColumn.isList {
        min-width: 92px;
        width: 92px;
    }
    .isList .chapterList {
        grid-template-columns: minmax(0, 1fr);
        grid-auto-rows: 46px;
        padding: 6px;
    }

    .book,
    .chapter {
        display: block;
        width: 100%;

        font: inherit;
        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }
    .book {
        height: 30px;
        padding: 0 8px 0 12px;
        font-size: 0.95em;
        border-inline-start: 2px solid transparent;

        text-align: start;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .chapter {
        padding: 0;

        font-size: 1.1em;
        font-weight: 600;
        text-align: center;
        background-color: var(--primary-darkest);
        border-radius: 5px;
    }
    .book:hover,
    .chapter:hover {
        background-color: var(--hover);
    }
    .book.isOpen {
        background-color: var(--focus);
        font-weight: bold;
    }
    .chapter.isOpen {
        color: var(--secondary-text);
        background-color: var(--secondary);
    }

    /* no room at the end, so it fits the narrow books */
    .testament {
        padding: 5px 0 5px 12px;

        font-size: 0.75em;
        font-weight: bold;
        text-transform: uppercase;
        opacity: 0.7;
    }

    /* a little under half, and the verses keep enough room in a small window */
    .chat {
        flex: 0 1 49%;
        min-width: 0;
        border-inline-end: 2px solid var(--primary-lighter);
    }

    .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 220px;
        background-color: var(--primary-darkest);
    }
    .chapterColumn + .text {
        flex-basis: 220px;
        min-width: 0;
    }
    /* as high as the head of the chat */
    .chapterHead {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 4px;

        height: 42px;
        padding-inline: 10px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .chapterName {
        min-width: 0;
        font-size: 0.95em;
        font-weight: bold;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .chapterText {
        flex: 1;
        min-height: 0;
    }
    .chapterText :global(.droparea > .ParentBlock) {
        display: block;
        height: 100%;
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

    .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        height: 51px;
        padding-inline: 14px;
        background-color: var(--primary);
    }
    .reference {
        font-size: 0.95em;
        font-weight: bold;
        opacity: 0.8;

        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .clear {
        flex-shrink: 0;
        padding: 6px 2px;

        font: inherit;
        font-size: 0.9em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .clear:hover {
        text-decoration: underline;
    }
    .add {
        flex-shrink: 0;
        margin-inline-start: auto;
    }

    @media screen and (max-width: 1400px) {
        .chapterColumn {
            width: 176px;
        }
    }

    @media screen and (max-width: 1150px) {
        .books {
            width: 126px;
        }
        .chapterColumn {
            width: 126px;
        }
        /* the verses give way, so nothing is pushed out of the page */
        .text {
            min-width: 0;
        }
    }
</style>
