<script lang="ts">
    import { dictionary, drawerTabsData, scriptures, scriptureSettings } from "../../stores"
    import { translateText } from "../../utils/language"
    import { loadJsonBible } from "../drawer/bible/scripture"
    import T from "../helpers/T.svelte"
    import SegmentedButtons from "../present/SegmentedButtons.svelte"
    import ToolColor, { toolWindow } from "../present/ToolColor.svelte"
    import { type BibleVerse, openBibleId, openedBible } from "./openBible"
    import { getVerseButtons, getVerseChange, hasJesusWords, isJesusText, type VerseButton, VERSES_PER_SLIDE } from "./verseTools"

    // How verses are put on slides. The ones on the screen follow at once, the ones in the service when they are added again.

    $: buttons = getVerseButtons($scriptureSettings)

    function set(button: VerseButton, value: string | number) {
        const change = getVerseChange(button, value)
        if (change) scriptureSettings.update((a) => ({ ...a, ...change }))
    }

    $: text = (id: string, replace: string[] = []) => translateText(`present.${id}`, $dictionary, replace)
    $: HIDE_SHOW = [
        { value: "hide", text: text("hide") },
        { value: "show", text: text("show") }
    ]

    // VERSES PER SLIDE

    let moreElem: HTMLElement | undefined
    let moreButton: HTMLElement | null = null
    function pressPerSlide(value: string | number) {
        if (value !== "more") set("perSlide", value)
        else moreButton = moreButton ? null : moreElem?.querySelector<HTMLElement>("button:last-of-type") || null
    }

    // FIELDS

    function getShown(button: VerseButton) {
        const { count, splitAfter, tolerance } = getVerseButtons($scriptureSettings)
        return String(button === "splitAfter" ? splitAfter : button === "tolerance" ? tolerance : count)
    }
    function typed(button: VerseButton, e: Event) {
        const field = e.target as HTMLInputElement
        // only looking at the number should not turn "Automatic" off
        if (field.value === getShown(button)) return
        set(button, field.value)
        // it can be outside the limits, or no number
        field.value = getShown(button)
    }
    function fieldKeydown(e: KeyboardEvent) {
        // don't clear or change what is on screen
        e.stopPropagation()
        if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLElement).blur()
    }
    function moreKeydown(e: KeyboardEvent) {
        if (e.key === "Enter") {
            // also for the number that was already there
            set("perSlide", (e.target as HTMLInputElement).value)
            moreButton = null
        }
        fieldKeydown(e)
    }
    function focusField(field: HTMLInputElement) {
        field.focus()
        field.select()
    }

    // JESUS WORDS

    $: tabId = $drawerTabsData.scripture?.activeSubTab || ""
    $: bibleIds = $scriptures[tabId]?.collection?.versions || [$openBibleId]
    $: bibleKey = bibleIds.join(" ")

    /** if a Bible has them, by its id */
    let known: { [id: string]: boolean } = {}
    $: findJesusWords(bibleKey)
    async function findJesusWords(_key: string) {
        for (const id of bibleIds) {
            if (!id || known[id] !== undefined) continue
            const books = await loadJsonBible(id)
                .then((bible) => bible?.data.books)
                .catch(() => undefined)
            if (books) known[id] = known[id] || hasJesusWords(books as any)
        }
    }
    // of a Bible from the internet only the open chapter is known
    $: checkChapter($openedBible.id, $openedBible.verses)
    function checkChapter(id: string, verses: BibleVerse[] | null) {
        if (!known[id] && verses?.some((verse) => isJesusText(verse.html))) known[id] = true
    }
    $: hasRed = bibleIds.some((id) => known[id])
</script>

<div class="verseTools">
    <SegmentedButtons label="scripture.verse_numbers" options={HIDE_SHOW} active={[buttons.numbers]} on:select={(e) => set("numbers", e.detail)} />
    <SegmentedButtons
        label="present.each_verse"
        options={[
            { value: "new", text: text("new_line") },
            { value: "same", text: text("same_line") }
        ]}
        active={[buttons.lines]}
        on:select={(e) => set("lines", e.detail)}
    />

    <div class="perSlide" bind:this={moreElem}>
        <SegmentedButtons label="present.verses_per_slide" options={[{ value: "auto", text: text("automatic") }, ...VERSES_PER_SLIDE.map((value) => ({ value })), { value: "more", text: buttons.perSlide === "more" ? text("more_number", [String(buttons.count)]) : text("more") }]} active={[buttons.perSlide]} on:select={(e) => pressPerSlide(e.detail)} />
    </div>

    <SegmentedButtons
        label="present.long_verses"
        options={[
            { value: "whole", text: text("keep_whole") },
            { value: "split", text: text("split_verse") }
        ]}
        active={[buttons.long]}
        on:select={(e) => set("long", e.detail)}
    />
    <SegmentedButtons label="present.verse_letters" options={HIDE_SHOW} active={[buttons.letters]} disabled={buttons.long !== "split"} on:select={(e) => set("letters", e.detail)} />
    <label class="field">
        <span class="fieldName"><T id="present.split_after" /></span>
        <input value={buttons.splitAfter} inputmode="numeric" disabled={buttons.long !== "split"} on:focus={(e) => e.currentTarget.select()} on:keydown={fieldKeydown} on:blur={(e) => typed("splitAfter", e)} />
    </label>
    <label class="field">
        <span class="fieldName"><T id="scripture.tolerance" /></span>
        <input value={buttons.tolerance} inputmode="numeric" disabled={buttons.long !== "split"} on:focus={(e) => e.currentTarget.select()} on:keydown={fieldKeydown} on:blur={(e) => typed("tolerance", e)} />
    </label>

    {#if hasRed}
        <SegmentedButtons
            label="scripture.red_jesus"
            options={[
                { value: "off", text: text("sound_off") },
                { value: "on", text: text("switch_on") }
            ]}
            active={[buttons.red]}
            on:select={(e) => set("red", e.detail)}
        />
        <!-- keeps its place -->
        <div class="redColor" class:isOff={buttons.red === "off"}>
            <ToolColor name="scripture.red_jesus" color={buttons.redColor} disabled={buttons.red === "off"} on:color={(e) => set("redColor", e.detail)} />
        </div>
    {/if}
</div>

{#if moreButton}
    <div class="floatWindow" use:toolWindow={{ anchor: moreButton, close: () => (moreButton = null) }}>
        <label class="field">
            <span class="fieldName"><T id="scripture.max_verses" /></span>
            <input value={buttons.count} inputmode="numeric" use:focusField on:keydown={moreKeydown} on:blur={(e) => typed("perSlide", e)} />
        </label>
    </div>
{/if}

<style>
    .verseTools {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 10px 24px;
        padding: 10px 14px;
    }
    /* the words on these buttons say too little without their name */
    .verseTools :global(.control .label) {
        display: block;
    }
    .verseTools :global(.control .buttons) {
        height: 32px;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .fieldName {
        font-size: 0.72em;
        opacity: 0.8;
        white-space: nowrap;
    }
    input {
        width: 64px;
        height: 32px;

        font: inherit;
        font-size: 0.9em;
        text-align: center;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        user-select: text;
    }
    input:disabled {
        opacity: 0.5;
    }

    .redColor.isOff {
        visibility: hidden;
    }

    .floatWindow {
        position: fixed;
        z-index: 20;
        padding: 10px 12px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .verseTools {
            gap: 8px 14px;
            padding-block: 8px;
        }
    }
</style>
