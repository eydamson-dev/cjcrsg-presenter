<script lang="ts">
    import type { Item } from "../../../types/Show"
    import { drawerTabsData, outputs, scriptureSettings, styles, templates } from "../../stores"
    import { getScriptureSlidesNew, getScriptureTemplateId, useOldScriptureSystem } from "../drawer/bible/scripture"
    import T from "../helpers/T.svelte"
    import BackgroundPicture from "../present/BackgroundPicture.svelte"
    import { openedBible } from "./openBible"
    import { getOutputTemplate, getScripturePreview, useNewTemplates } from "./scriptureTemplate"

    // A large picture of a verse as it looks for all scripture, in place of the verses.

    /** the words in the picture */
    export let verse: number | string | undefined
    /** also what is special about the template */
    export let withNotes = false

    $: templateId = [$templates, $scriptureSettings, $outputs, $styles] && getScriptureTemplateId()
    $: settings = $templates[templateId]?.settings

    $: hasOutputTemplate = [$outputs, $styles] && !!getOutputTemplate()
    $: isOld = [$templates] && useOldScriptureSystem(templateId)

    // WORDS

    let words: { items: Item[]; values: { [key: string]: any } } | null = null
    let latest = 0
    $: loadWords($openedBible.book, $openedBible.chapter, verse, $drawerTabsData.scripture?.activeSubTab || "", [templateId, $templates, $scriptureSettings])
    async function loadWords(book: number | string | null, chapter: number | null, number: number | string | undefined, bible: string, _style: unknown) {
        const current = ++latest
        if (book === null || chapter === null || number === undefined) {
            words = null
            return
        }

        const reference = { book, chapters: [chapter], verses: [[number]] }
        const { slides, slideDynamicValues } = await getScriptureSlidesNew({ selectedChapters: reference.chapters, selectedVerses: reference.verses, source: { bible, reference } }, true)
        if (current === latest) words = { items: slides[0] || [], values: slideDynamicValues[0] || {} }
    }

    $: preview = words ? getScripturePreview(settings, words.items, words.values) : null
</script>

<div class="background">
    <div class="for">
        <span><T id="present.for_scripture" /></span>
        {#if withNotes && hasOutputTemplate}
            <span class="note"><T id="present.scripture_output_template" /></span>
        {/if}
        {#if withNotes && isOld}
            <span class="note"><T id="present.scripture_old_template" /></span>
            {#if !hasOutputTemplate}
                <button type="button" class="link" on:click={() => useNewTemplates(true)}><T id="present.scripture_default_template" /></button>
            {/if}
        {/if}
    </div>
    <div class="big">
        {#if preview}<BackgroundPicture {preview} />{/if}
    </div>
</div>

<style>
    .background {
        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: hidden auto;
    }

    .for {
        display: flex;
        flex-wrap: wrap;
        flex-shrink: 0;
        gap: 2px 14px;
        padding: 9px 14px 7px;
        white-space: normal;
        font-size: 0.85em;
    }
    .note {
        opacity: 0.8;
    }
    .link {
        padding: 0;
        font: inherit;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .link:hover {
        text-decoration: underline;
    }
    .big {
        position: relative;
        flex: 1 0 90px;
        margin: 0 14px;
    }
</style>
