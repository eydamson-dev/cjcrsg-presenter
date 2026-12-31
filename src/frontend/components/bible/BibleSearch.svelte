<script lang="ts">
    import { createEventDispatcher, onDestroy, tick } from "svelte"
    import { activePopup, activeScripture, contextActive, customScriptureBooks, dictionary, guideActive, scriptures, scriptureSettings, selected, special } from "../../stores"
    import { wait } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { isTypingTarget } from "../../utils/shortcutsHelper"
    import { loadJsonBible } from "../drawer/bible/scripture"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Loader from "../main/Loader.svelte"
    import { highlightText } from "../quicksearch/searchHighlight"
    import { chatDraft, isChatOpen, openChat, sendQuestion } from "./chat/bibleChats"
    import { type Found, type SearchAnswer, searchBible } from "./bibleSearch"
    import BookMode from "./BookMode.svelte"
    import { listBooks, loadOtherBookNames, rememberBookNames } from "./bookMode"
    import { bibleSide, toggleHistory } from "./liveVerses"
    import { openBibleId, openChapter, openedBible, bibleSearch as searchText, searchWanted } from "./openBible"
    import { showVerses } from "./showVerses"
    import { toReference } from "./verseList"

    /** the history or an example verse lies over the middle, where the chat is */
    export let isCovered = false

    const dispatch = createEventDispatcher<{ uncover: void }>()

    const LOAD_TIMEOUT = 20000
    // a Bible from the internet is asked when the typing stops
    const DELAY = { local: 150, online: 600 }

    $: id = $openBibleId
    $: isOnline = !!$scriptures[id]?.api
    $: names = $customScriptureBooks[id]
    $: divider = $scriptureSettings.referenceDivider || ":"
    $: openBook = $openedBible.book

    let field: HTMLInputElement | undefined
    let listElem: HTMLElement | undefined
    let isOpen = false
    let isPending = false
    let answer: SearchAnswer | null = null
    let error: "" | "missing" | "failed" = ""
    let active = 0

    $: textChanged($searchText)
    function textChanged(text: string) {
        isOpen = !!text.trim()
    }

    // BOOK MODE

    let isBookMode = false
    // empty while another Bible is loading
    $: books = $openedBible.id === id ? $openedBible.books : []
    $: rememberBookNames(id, books, $customScriptureBooks[id])

    $: if (!books.length || $searchText || $searchWanted) isBookMode = false

    function openBooks() {
        if (!books.length) return false

        searchText.set("")
        isOpen = false
        isBookMode = true
        return true
    }

    // chapter and verse are typed behind the name
    async function takeBook(text: string) {
        isBookMode = false
        searchText.set(text)
        await tick()
        field?.focus()
        field?.setSelectionRange(text.length, text.length)
    }

    async function closeBooks(toSearch: boolean) {
        isBookMode = false
        if (!toSearch) return
        await tick()
        field?.focus()
    }

    // "/" from anywhere on the page
    function pageKeydown(e: KeyboardEvent) {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
        if ($activePopup || $contextActive || $guideActive || isTypingTarget(e.target as Element)) return

        if (openBooks()) e.preventDefault()
    }

    // SEARCH

    let latest = 0
    let timeout: NodeJS.Timeout | null = null
    let startSearch: () => Promise<void> = () => Promise.resolve()

    $: key = JSON.stringify([id, $searchText.trim(), names, divider, openBook, Object.keys($special.bibleBookNames || {})])
    $: queryChanged(key)
    function queryChanged(_key: string) {
        if (timeout) clearTimeout(timeout)
        const searchId = ++latest
        const query = $searchText.trim()
        if (!query || !id) {
            answer = null
            error = ""
            isPending = false
            return
        }

        // only the first time, and the search runs again when they are there
        loadOtherBookNames()

        isPending = true
        let running: Promise<void> | null = null
        startSearch = () => (running ??= search(searchId, query))
        timeout = setTimeout(startSearch, isOnline ? DELAY.online : DELAY.local)
    }

    async function search(searchId: number, query: string) {
        const load = async () => {
            const bible = await loadJsonBible(id)
            const bibleBooks = bible?.data.books
            if (!bible || !bibleBooks?.length) return null

            const otherNames = listBooks(bibleBooks, names, $special.bibleBookNames, id, $scriptures).map((a) => a.names.slice(1))
            return searchBible(bible, query, { names, otherNames, divider, openBook, isOnline })
        }
        const tooLong = wait(LOAD_TIMEOUT).then(() => {
            throw new Error("It took too long")
        })

        let found: SearchAnswer | null = null
        let failed: typeof error = ""
        try {
            found = await Promise.race([load(), tooLong])
            if (!found) failed = "missing"
        } catch (err) {
            console.error("Could not search the Bible:", err)
            failed = "failed"
        }
        // something else was typed meanwhile
        if (searchId !== latest) return

        answer = found
        error = failed
        isPending = false
        active = 0
        if (listElem) listElem.scrollTop = 0
    }

    function retry() {
        answer = null
        error = ""
        queryChanged(key)
        field?.focus()
    }

    // RESULTS

    $: groups = answer?.groups || []
    $: results = groups.flatMap((a) => a.results)
    $: isActiveChapter = groups.some((a) => a.type === "books" && a.results.includes(results[active]))
    // a search online shows nothing of the old text
    $: isLoading = isPending && (isOnline || (!answer && !error))

    // the AI is offered for all that is not a place that was found
    const hasPlace = (value: SearchAnswer | null) => !!value?.groups.some((a) => a.type !== "words")
    $: canAskAi = !isLoading && !hasPlace(answer)

    function askAi() {
        const words = $searchText.trim()
        if (!words) return

        close()
        field?.blur()
        showChat()
        // no AI yet, or the chat still waits
        if (!sendQuestion(words)) chatDraft.set(words)
    }

    const headings = { verses: "bible.search_verses", books: "bible.search_books", words: "bible.search_words" }

    // a book or chapter is only opened, because no verse was asked for
    // from the answer itself, because Enter can come before "groups" follows it
    const isChapter = (found: Found) => !!answer?.groups.some((a) => a.type === "books" && a.results.includes(found))

    function choose(found: Found, show = !isChapter(found)) {
        const reference = toReference(found.refs)
        if (!reference) return

        const bibleId = id
        close()
        // the arrow keys and space should step through the verses again
        field?.blur()

        selected.set({ id: "scripture", data: [] })
        activeScripture.set({ id: bibleId, reference })
        openChapter(reference.book, reference.chapters[0])
        if (show) showVerses(found.refs)
    }

    function close() {
        searchText.set("")
        isOpen = false
    }

    /** Ctrl also shows the first verse of a chapter. */
    async function enter(withCtrl: boolean) {
        // Enter can come before the answer
        const searchId = latest
        if (isPending) {
            if (timeout) clearTimeout(timeout)
            await startSearch()
        }
        if (searchId !== latest || !isOpen) return

        const found = answer?.groups.flatMap((a) => a.results)[active]
        if (found) choose(found, withCtrl || undefined)
        else if (!withCtrl && !hasPlace(answer)) askAi()
    }

    async function move(step: number) {
        // the line of the AI comes after the results
        active = Math.max(0, Math.min(results.length - (canAskAi ? 0 : 1), active + step))
        await tick()
        listElem?.querySelector(".isActive")?.scrollIntoView({ block: "nearest" })
    }

    // KEYBOARD

    function keydown(e: KeyboardEvent) {
        if (e.isComposing) return

        if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
            if (openBooks()) e.preventDefault()
        } else if (e.key === "Escape") {
            if (!$searchText) return
            // it would also clear the screen
            e.preventDefault()
            e.stopPropagation()
            close()
        } else if (e.key === "Tab") {
            isOpen = false
        } else if (e.key === "Enter") {
            if (!$searchText.trim()) return
            e.preventDefault()
            if (!isOpen) isOpen = true
            else if (!e.repeat) enter(e.ctrlKey || e.metaKey)
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!$searchText.trim()) return
            e.preventDefault()
            if (!isOpen) isOpen = true
            else move(e.key === "ArrowDown" ? 1 : -1)
        }
    }

    function open() {
        if ($searchText.trim()) isOpen = true
    }

    function mousedown(e: MouseEvent) {
        if ((e.target as Element).closest(".bibleSearch")) return
        isOpen = false
        isBookMode = false
    }

    function showHistory() {
        isOpen = false
        toggleHistory()
    }

    function toggleChat() {
        isOpen = false
        isBookMode = false
        // a chat that is covered is brought into view, and not closed
        if ($isChatOpen && !isCovered) isChatOpen.set(false)
        else showChat()
    }

    function showChat() {
        dispatch("uncover")
        openChat()
    }

    // opened from another part of the app
    $: if ($searchWanted && field) takeFocus()
    async function takeFocus() {
        searchWanted.set(false)
        await tick()
        field?.focus()
    }

    onDestroy(() => {
        if (timeout) clearTimeout(timeout)
        latest++
        searchText.set("")
    })
</script>

<svelte:window on:mousedown={mousedown} on:keydown={pageKeydown} />

<div class="find bibleSearch">
    {#if isBookMode}
        <BookMode {id} {books} on:pick={(e) => takeBook(e.detail)} on:close={(e) => closeBooks(e.detail)} />
    {:else}
        <div class="field">
            <Icon id="search" white />
            <input class="input" type="text" spellcheck="false" autocomplete="off" placeholder={translateText("bible.search_placeholder", $dictionary)} bind:this={field} bind:value={$searchText} on:input={open} on:focus={open} on:click={open} on:keydown={keydown} />
            {#if $searchText}
                <MaterialButton
                    style="padding: 6px;"
                    title="clear.general"
                    on:click={() => {
                        close()
                        field?.focus()
                    }}
                >
                    <Icon id="close" white />
                </MaterialButton>
            {/if}
            <MaterialButton style="padding: 5px 9px;gap: 7px;" title="bible.find_book [/]" disabled={!books.length} on:click={openBooks}>
                <Icon id="scripture" white />
                <T id="bible.search_books" />
                <span class="key">/</span>
            </MaterialButton>
            <MaterialButton style="padding: 6px;" title="popup.history [Ctrl+H]" isActive={$bibleSide === "history"} on:click={showHistory}>
                <Icon id="history" size={1.2} white />
            </MaterialButton>
        </div>
    {/if}

    <MaterialButton variant="contained" icon="ai" style="flex-shrink: 0;height: 36px;padding: 0 15px;" on:click={toggleChat}>
        <T id="bible.ask_ai" />
    </MaterialButton>
</div>

{#if isOpen}
    <div class="overlay bibleSearch">
        <div class="results">
            <div class="list" bind:this={listElem}>
                {#if isLoading}
                    <div class="loading"><Loader /></div>
                {:else if error}
                    <p class="message"><T id={error === "missing" ? "error.bible" : isOnline ? "error.bible_api" : "error.load"} /></p>
                {:else if answer}
                    {#if answer.missing}
                        <p class="message">{translateText(answer.missing.type === "chapter" ? "bible.no_chapter" : "bible.no_verse", $dictionary, [answer.missing.name, String(answer.missing.number)])}</p>
                    {/if}

                    {#each groups as group}
                        <p class="heading">{translateText(headings[group.type], $dictionary, [`${group.total}${group.isMore ? "+" : ""}`])}</p>

                        {#each group.results as found}
                            {@const index = results.indexOf(found)}
                            <!-- the field keeps the focus -->
                            <button class="result {group.type}" class:isActive={index === active} on:mousedown|preventDefault on:mousemove={() => (active = index)} on:click={() => choose(found)}>
                                {#if group.type === "books"}
                                    <Icon id="scripture" white />
                                {/if}
                                <span class="name">{found.name}</span>
                                <span class="text" dir="auto">
                                    {#if group.type === "words"}
                                        {@html highlightText(found.text, $searchText.trim())}
                                    {:else}
                                        {found.text}
                                    {/if}
                                </span>
                                {#if group.type === "verses" && found.refs.length > 1}
                                    <span class="count">{translateText("bible.verse_count", $dictionary, [String(found.refs.length)])}</span>
                                {/if}
                            </button>
                        {/each}
                    {/each}

                    {#if answer.failed}
                        <p class="message"><T id={isOnline ? "error.bible_api" : "error.load"} /></p>
                    {:else if !groups.length && !answer.missing}
                        <p class="message"><T id="bible.nothing_found" /></p>
                    {/if}
                {/if}

                {#if !isLoading && (error || answer?.failed)}
                    <div class="retry">
                        <MaterialButton variant="outlined" icon="refresh" style="padding: 6px 16px;" on:click={retry}>
                            <T id="bible.try_again" />
                        </MaterialButton>
                    </div>
                {/if}
            </div>

            {#if canAskAi}
                <button class="result askAi" class:isActive={active === results.length} on:mousedown|preventDefault on:mousemove={() => (active = results.length)} on:click={askAi}>
                    <Icon id="ai" />
                    <span class="askText">{translateText("bible.ask_ai_about", $dictionary, [$searchText.trim()])}</span>
                </button>
            {/if}

            {#if results[active] && !isLoading}
                <div class="keys">
                    <span><b>Enter</b> <T id={isActiveChapter ? "bible.enter_opens" : "bible.enter_shows"} /></span>
                </div>
            {/if}
        </div>
    </div>
{/if}

<style>
    .find {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 10px;

        height: 52px;
        padding: 0 10px;
        border-bottom: 2px solid var(--primary-lighter);
    }

    :global(.bibleSearch .field) {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 8px;
        min-width: 0;

        height: 36px;
        padding-inline: 10px 2px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    :global(.bibleSearch .field:focus-within) {
        border-color: var(--secondary);
    }
    :global(.bibleSearch .input) {
        flex: 1;
        min-width: 0;

        font: inherit;
        color: var(--text);
        background: transparent;
        border: none;
        outline: none;
    }
    :global(.bibleSearch .input::placeholder) {
        color: var(--text);
        opacity: 0.4;
    }

    .key {
        padding: 3px 7px;

        font-size: 0.8em;
        font-weight: 600;
        line-height: 1;
        border: 1px solid color-mix(in srgb, currentColor 50%, transparent);
        border-radius: 4px;
    }

    /* over the page, below the field, and never taller than the page */
    :global(.overlay.bibleSearch) {
        position: absolute;
        inset: 49px 10px 8px;
        z-index: 5;

        display: flex;
        flex-direction: column;
        pointer-events: none;
    }
    :global(.bibleSearch .results) {
        display: flex;
        flex-direction: column;
        min-height: 0;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        box-shadow: 0 6px 16px rgb(0 0 0 / 0.5);
        pointer-events: auto;
    }
    :global(.bibleSearch .list) {
        overflow: hidden auto;
    }

    .loading {
        display: flex;
        justify-content: center;
        padding: 18px;
    }
    :global(.bibleSearch .message) {
        padding: 14px;
        white-space: normal;
    }
    .retry {
        display: flex;
        justify-content: center;
        padding-bottom: 14px;
    }

    :global(.bibleSearch .heading) {
        padding: 12px 14px 4px;
        font-size: 0.8em;
        font-weight: bold;
        opacity: 0.6;
    }

    :global(.bibleSearch .result) {
        display: flex;
        align-items: baseline;
        gap: 14px;

        width: 100%;
        padding: 8px 14px;

        font: inherit;
        font-size: 0.95em;
        line-height: 1.45;
        text-align: start;
        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }
    :global(.bibleSearch .result.isActive) {
        background-color: var(--hover);
    }
    :global(.bibleSearch .result svg) {
        flex-shrink: 0;
        align-self: center;
    }
    :global(.bibleSearch .name) {
        flex-shrink: 0;
        max-width: 40%;
        min-width: 90px;

        font-weight: bold;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .text {
        flex: 1;
        min-width: 0;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    .books .text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .verses .text {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        overflow: hidden;
    }
    .text :global(mark) {
        color: inherit;
        font-weight: bold;
        background-color: color-mix(in srgb, var(--secondary) 35%, transparent);
        border-radius: 2px;
    }
    :global(.bibleSearch .count) {
        flex-shrink: 0;
        font-size: 0.9em;
        opacity: 0.6;
    }

    .askAi {
        flex-shrink: 0;
        border-top: 1px solid var(--primary-lighter);
    }
    .askText {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    :global(.bibleSearch .keys) {
        display: flex;
        flex-wrap: wrap;
        flex-shrink: 0;
        gap: 4px 20px;

        padding: 8px 14px;
        border-top: 1px solid var(--primary-lighter);
        font-size: 0.85em;
    }
    :global(.bibleSearch .keys span) {
        opacity: 0.8;
    }
</style>
