<script lang="ts">
    import { tick } from "svelte"
    import { defaultBibleBookNames } from "../../converters/bebliaBible"
    import { activePopup, activeScripture, activeTriggerFunction, customScriptureBooks, drawerTabsData, localeDirection, resized, scriptures, selected } from "../../stores"
    import { startResizing, stopResizing } from "../../utils/cursor"
    import { getAccess } from "../../utils/profile"
    import EmptyDrawer from "../drawer/EmptyDrawer.svelte"
    import { getVerseIdParts } from "../drawer/bible/scripture"
    import T from "../helpers/T.svelte"
    import { getDropWords } from "../helpers/templateDrop"
    import IconSwitch from "../inputs/IconSwitch.svelte"
    import { toolsHidden } from "../present/foldedTools"
    import DropArea from "../system/DropArea.svelte"
    import BibleBackground from "./BibleBackground.svelte"
    import BibleHistory from "./BibleHistory.svelte"
    import BibleRow from "./BibleRow.svelte"
    import BibleSearch from "./BibleSearch.svelte"
    import BibleTools from "./BibleTools.svelte"
    import BibleChat from "./chat/BibleChat.svelte"
    import { isChatOpen } from "./chat/bibleChats"
    import { isChapterList, switchChapterView } from "./chapterView"
    import { limitChapterWidth, MIN_BOOKS_WIDTH, MIN_CHAPTER_LIST_WIDTH, MIN_CHAPTERS_WIDTH } from "./chapterWidth"
    import { clearSelection, openBibleId, openChapter, openedBible, openSelection, selectChapter } from "./openBible"
    import { bibleSide } from "./liveVerses"
    import { getTestaments } from "./testaments"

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

    $: ({ id, books, book, chapters, chapter, verses } = $openedBible)
    $: bookNames = books.map((a, i) => $customScriptureBooks[id]?.[i] || a.name)
    $: testaments = getTestaments(books)
    $: canRename = !$scriptures[id]?.api && !$scriptures[$drawerTabsData.scripture?.activeSubTab || ""]?.collection
    const defaultNames: string[] = Object.values(defaultBibleBookNames)

    const isSame = (a: number | string | null | undefined, b: number | string | null | undefined) => String(a) === String(b)

    // SELECTION

    $: reference = $activeScripture.reference
    $: selectedInChapter = reference && isSame(reference.book, book) ? reference.verses[reference.chapters.findIndex((a) => isSame(a, chapter))] || [] : []
    $: selectedNumbers = new Set(selectedInChapter.map((a) => getVerseIdParts(a).id))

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

    // OVER THE MIDDLE

    $: showExample = tab !== "verses" && !$toolsHidden
    $: showHistory = $bibleSide === "history"

    function uncover() {
        bibleSide.set("verses")
        // folded tools show no example, so their tab stays
        if (showExample) tab = "verses"
    }

    // WIDTH OF THE CHAPTERS

    const LINE_WIDTH = 2
    // each look has its own width, and nothing saved is the width of the styles
    $: widthId = $isChapterList ? "bibleChapterList" : "bibleChapters"
    $: savedWidth = $resized[widthId]
    $: minWidth = $isChapterList ? MIN_CHAPTER_LIST_WIDTH : MIN_CHAPTERS_WIDTH

    let chapterColumn: HTMLElement | undefined
    let drag: { x: number; width: number; moved: boolean } | null = null

    function startDrag(e: PointerEvent) {
        if (e.button !== 0 || !chapterColumn) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        startResizing("ew-resize")
        drag = { x: e.clientX, width: chapterColumn.offsetWidth, moved: false }
    }

    function moveDrag(e: PointerEvent) {
        const row = chapterColumn?.parentElement
        if (!drag || !row) return
        // the chapters are at the end of the row, so they grow towards its start
        const way = (drag.x - e.clientX) * ($localeDirection === "rtl" ? -1 : 1)
        if (!way && !drag.moved) return
        drag.moved = true

        const width = limitChapterWidth(drag.width + way, row.clientWidth - LINE_WIDTH, $isChapterList)
        if (width !== $resized[widthId]) resized.update((a) => ({ ...a, [widthId]: width }))
    }

    function endDrag() {
        if (!drag) return
        drag = null
        stopResizing()
    }

    // the line goes away with the page, or when the chat takes its place
    const endWithLine = (_line: HTMLElement) => ({ destroy: endDrag })

    function normalWidth() {
        resized.update((a) => {
            const { [widthId]: _removed, ...rest } = a
            return rest
        })
    }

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
                <BibleSearch isCovered={showExample || showHistory} on:uncover={uncover} />

                <div class="middle">
                    <DropArea id="item" {...getDropWords($selected.id, "scripture")} file>
                        <div class="columns">
                            <!-- only covered, so an answer that is coming in to the chat is not lost -->
                            <div class="under" inert={showExample || showHistory || undefined}>
                                {#if $isChatOpen}
                                    <div class="chat"><BibleChat /></div>
                                {:else if books.length}
                                    <div class="books" bind:this={booksElem}>
                                        {#each testaments as testament}
                                            {#if testament.title}
                                                <p class="testament"><T id={testament.title} /></p>
                                            {/if}
                                            <div class="group">
                                                {#each testament.books as { book: item, index }}
                                                    <button id={item.number.toString()} class="book {canRename && defaultNames.includes(item.name) ? 'context #bible_book_local' : ''}" class:isOpen={isSame(item.number, book)} style="border-inline-start-color: {item.color || 'transparent'};" on:click={() => openChapter(item.number)}>
                                                        {bookNames[index]}
                                                    </button>
                                                {/each}
                                            </div>
                                        {/each}
                                    </div>

                                    <!-- no selected text and no drag to the service. Not on pointerdown: that stops mousedown, which closes the search results -->
                                    <!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
                                    <div class="divider" class:isDragging={drag} role="separator" aria-orientation="vertical" style="width: {LINE_WIDTH}px;" use:endWithLine on:mousedown|preventDefault on:pointerdown={startDrag} on:pointermove={moveDrag} on:pointerup={endDrag} on:pointercancel={endDrag} on:lostpointercapture={endDrag} on:dblclick={normalWidth} />

                                    <div class="chapterColumn" class:isList={$isChapterList} bind:this={chapterColumn} style={savedWidth ? `width: clamp(${minWidth}px, ${savedWidth}px, calc(100% - ${MIN_BOOKS_WIDTH + LINE_WIDTH}px));` : ""}>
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
                            </div>

                            {#if showExample}
                                <div class="over" inert={showHistory || undefined}>
                                    <BibleBackground verse={(verses?.find((a) => selectedNumbers.has(a.number)) || verses?.[0])?.number} withNotes={tab === "text"} />
                                </div>
                            {/if}
                            {#if showHistory}
                                <div class="over"><BibleHistory /></div>
                            {/if}
                        </div>
                    </DropArea>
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

    .middle {
        flex: 1;
        min-height: 0;
    }
    .middle :global(.droparea > .ParentBlock) {
        display: block;
        height: 100%;
    }
    .columns {
        position: relative;
        height: 100%;
    }
    .under {
        display: flex;
        height: 100%;
    }
    /* below the results of the search, and above all in the chat */
    .over {
        position: absolute;
        inset: 0;
        z-index: 1;
        background-color: var(--primary-darkest);
    }

    .books,
    .chapterList {
        position: relative;
        overflow: hidden auto;
    }
    .books {
        flex: 1;
        min-width: 0;
        padding: 8px 6px;
    }
    .divider {
        position: relative;
        /* above the lists, and as low as what covers them */
        z-index: 1;
        flex-shrink: 0;
        background-color: var(--primary-lighter);
        cursor: ew-resize;
        touch-action: none;
    }
    /* the place to grab: 10px, less over the books so their scrollbar stays free */
    .divider::before {
        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        inset-inline-start: -3px;
        inset-inline-end: -5px;
    }
    .divider:hover,
    .divider.isDragging {
        background-color: var(--secondary);
    }
    /* down, and then on to the next column */
    .group {
        columns: 150px 4;
        column-gap: 2px;
    }

    .chapterColumn {
        display: flex;
        flex-shrink: 0;
        flex-direction: column;
        width: clamp(130px, 33%, 400px);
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
        /* as many in a row as there is room for */
        grid-template-columns: repeat(auto-fill, minmax(50px, 1fr));
        grid-auto-rows: 44px;
        align-content: start;
        gap: 5px;

        min-height: 0;
        padding: 8px;
    }
    .chapterColumn.isList {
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
        height: 32px;
        break-inside: avoid;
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

    .testament {
        padding: 5px 0 5px 12px;

        font-size: 0.75em;
        font-weight: bold;
        text-transform: uppercase;
        opacity: 0.7;
    }

    /* over all of the middle, and stacked by itself so its lists stay below what covers it */
    .chat {
        position: relative;
        z-index: 0;
        flex: 1;
        min-width: 0;
    }
</style>
