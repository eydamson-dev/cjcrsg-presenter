<script lang="ts">
    import { createEventDispatcher, onMount, tick } from "svelte"
    import { customScriptureBooks, dictionary, scriptures, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { loadJsonBible } from "../drawer/bible/scripture"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { findBookNames, getChapterCount, listBooks, loadOtherBookNames, markLetters, moveInGrid, splitNumbers } from "./bookMode"
    import type { BibleBook } from "./openBible"

    // the styles of the field and the list are the ones of the search, in "BibleSearch"

    export let id: string
    export let books: BibleBook[]

    // "close" says if the search field should get the cursor again
    const dispatch = createEventDispatcher<{ pick: string; close: boolean }>()

    let input: HTMLInputElement | undefined
    let listElem: HTMLElement | undefined
    let listWidth = 0
    let value = ""
    let active = 0
    let chapterCounts: number[] = []

    onMount(() => {
        input?.focus()
        loadOtherBookNames()
        countChapters()
    })

    async function countChapters() {
        if ($scriptures[id]?.api) return
        const bible = await loadJsonBible(id)
        chapterCounts = bible?.data.books.map((a) => a.chapters?.length || 0) || []
    }

    $: list = listBooks(books, $customScriptureBooks[id], $special.bibleBookNames, id, $scriptures)
    $: ({ text, numbers } = splitNumbers(value))
    $: isGrid = !text
    $: matches = isGrid ? [] : findBookNames(list, text)
    $: count = isGrid ? list.length : matches.length
    $: current = Math.max(0, Math.min(active, count - 1))

    // GRID

    const COLUMN_WIDTH = 140
    $: columns = listWidth ? Math.max(2, Math.min(6, Math.floor(listWidth / COLUMN_WIDTH))) : 6
    $: groups =
        list.length === 66
            ? [
                  { title: "bible.old_testament", from: 0, to: 39 },
                  { title: "bible.new_testament", from: 39, to: 66 }
              ]
            : [{ title: "", from: 0, to: list.length }]

    // KEYBOARD AND MOUSE

    function typed() {
        active = 0
        if (listElem) listElem.scrollTop = 0
    }

    function pick(index: number) {
        const bookIndex = isGrid ? index : matches[index]?.index
        const name = list[bookIndex ?? -1]?.names[0]
        if (name) dispatch("pick", `${name} ${numbers}`)
    }

    async function move(key: string) {
        if (isGrid)
            active = moveInGrid(
                current,
                key,
                groups.map((a) => a.to - a.from),
                columns
            )
        else active = Math.max(0, Math.min(count - 1, current + (key === "ArrowDown" ? 1 : -1)))

        await tick()
        listElem?.querySelector(".isActive")?.scrollIntoView({ block: "nearest" })
    }

    // the keys that are used here go no further, so the screen never changes
    function keydown(e: KeyboardEvent) {
        if (e.isComposing) return e.stopPropagation()

        const isSideways = e.key === "ArrowLeft" || e.key === "ArrowRight"
        const isArrow = e.key === "ArrowUp" || e.key === "ArrowDown" || (isSideways && isGrid)
        if (!isArrow && !["Tab", "Enter", "Escape"].includes(e.key) && !(e.key === "Backspace" && !value)) return

        e.preventDefault()
        e.stopPropagation()

        if (isArrow) move(e.key)
        else if (e.key === "Tab") pick(isGrid ? current : 0)
        else if (e.key === "Enter") {
            if (!e.repeat) pick(current)
        } else if (e.key === "Escape") dispatch("close", true)
        // holding the key to erase the letters should not also close
        else if (!e.repeat) dispatch("close", true)
    }

    function blur() {
        // another window keeps the cursor here
        if (document.activeElement !== input) dispatch("close", false)
    }

    // the field keeps the cursor. The list itself is left out, or its scrollbar could not be dragged
    function mousedown(e: MouseEvent) {
        if (e.target !== input && e.target !== listElem) e.preventDefault()
    }
</script>

<div class="field" role="presentation" on:mousedown={mousedown}>
    <span class="chip">
        <Icon id="scripture" style="fill: currentColor;" />
        <span class="chipText"><T id="bible.search_books" /></span>
    </span>
    <input class="input" type="text" spellcheck="false" autocomplete="off" placeholder={translateText("bible.book_placeholder", $dictionary)} bind:this={input} bind:value on:input={typed} on:keydown={keydown} on:blur={blur} />
    <MaterialButton style="padding: 6px;" title="actions.close" on:click={() => dispatch("close", true)}>
        <Icon id="close" white />
    </MaterialButton>
</div>

<div class="overlay bibleSearch">
    <div class="results" role="presentation" on:mousedown={mousedown}>
        <div class="list" bind:this={listElem} bind:clientWidth={listWidth}>
            {#if isGrid}
                {#each groups as group}
                    {#if group.title}
                        <p class="heading"><T id={group.title} /></p>
                    {/if}

                    <div class="grid" style="grid-template-columns: repeat({columns}, minmax(0, 1fr));grid-template-rows: repeat({Math.ceil((group.to - group.from) / columns)}, auto);">
                        {#each list.slice(group.from, group.to) as book, i}
                            {@const index = group.from + i}
                            <button class="result" class:isActive={index === current} on:mousemove={() => (active = index)} on:click={() => pick(index)}>
                                <span dir="auto">{book.names[0]}</span>
                            </button>
                        {/each}
                    </div>
                {/each}
            {:else if matches.length}
                <div class="matches">
                    {#each matches as match, index}
                        <button class="result match" class:isActive={index === current} on:mousemove={() => (active = index)} on:click={() => pick(index)}>
                            <Icon id="scripture" white />
                            <span class="name" dir="auto">
                                {#each markLetters(match.name, text) as part}{#if part.isMatch}<mark class="fit">{part.text}</mark>{:else}{part.text}{/if}{/each}
                                {numbers}
                                {#if match.also}
                                    <span class="also"
                                        >{#each markLetters(match.also, text) as part}{#if part.isMatch}<mark class="fit">{part.text}</mark>{:else}{part.text}{/if}{/each}</span
                                    >
                                {/if}
                            </span>
                            {#if getChapterCount(chapterCounts, match.index, list.length)}
                                <span class="count">{translateText(getChapterCount(chapterCounts, match.index, list.length) === 1 ? "bible.one_chapter" : "bible.chapter_count", $dictionary, [String(getChapterCount(chapterCounts, match.index, list.length))])}</span>
                            {/if}
                            {#if index === 0}
                                <span class="key">Tab</span>
                            {/if}
                        </button>
                    {/each}
                </div>
            {:else}
                <p class="message"><T id="bible.no_book" /></p>
            {/if}
        </div>

        <div class="keys">
            <span><b>Tab</b> <T id="bible.book_tab" /></span>
            <span><b><T id="bible.book_arrows" /></b> <T id="bible.book_enter" /></span>
            <span><b>Esc</b> <T id="bible.book_escape" /></span>
        </div>
    </div>
</div>

<style>
    .chip {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 7px;

        padding: 4px 10px;
        font-size: 0.9em;
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
        border-radius: 4px;
    }
    /* the whole hint of the field has to fit */
    @media screen and (max-width: 1150px) {
        .chipText {
            display: none;
        }
        .input::placeholder {
            font-size: 0.9em;
        }
    }

    .grid {
        display: grid;
        grid-auto-flow: column;
        gap: 0 4px;
        padding: 0 6px 8px;
    }
    .grid .result {
        min-width: 0;
        padding: 6px 9px;

        font-weight: 600;
        overflow-wrap: anywhere;
        border-radius: 4px;
    }

    .matches {
        padding: 4px 0;
    }
    .match .name {
        flex: 1;
        min-width: 0;
        max-width: none;
    }
    .also {
        margin-inline-start: 8px;
        font-weight: normal;
        opacity: 0.6;
    }
    .fit {
        color: inherit;
        background-color: color-mix(in srgb, var(--secondary) 35%, transparent);
        border-radius: 2px;
    }
    .key {
        flex-shrink: 0;
        padding: 3px 7px;

        font-size: 0.75em;
        font-weight: 600;
        line-height: 1;
        border: 1px solid color-mix(in srgb, currentColor 50%, transparent);
        border-radius: 4px;
    }
</style>
