<script lang="ts">
    import type { Item, Show, SlideData } from "../../../types/Show"
    import { drawerTabsData, outputs, scriptureSettings, styles, templates } from "../../stores"
    import { getScriptureSlidesNew, getScriptureTemplateId } from "../drawer/bible/scripture"
    import { getTemplateBackground } from "../helpers/templateBackground"
    import T from "../helpers/T.svelte"
    import BackgroundPicture from "../present/BackgroundPicture.svelte"
    import { canUseBackground } from "../present/backgroundTarget"
    import BackgroundTools from "../present/BackgroundTools.svelte"
    import { isScriptureTemplateShared } from "../present/templateBackgrounds"
    import { openedBible } from "./openBible"

    // The background of all scripture, in place of the verses.

    /** the words in the large picture */
    export let verse: number | string | undefined

    $: templateId = [$templates, $scriptureSettings] && getScriptureTemplateId()
    $: settings = $templates[templateId]?.settings
    $: disabled = [$templates, $scriptureSettings] && !canUseBackground({ type: "scripture", showId: "" })

    $: isShared = [$templates, $scriptureSettings, $styles, $outputs] && isScriptureTemplateShared()

    // WORDS

    let words: { items: Item[]; values: { [key: string]: any } } | null = null
    let latest = 0
    $: loadWords($openedBible.book, $openedBible.chapter, verse, $drawerTabsData.scripture?.activeSubTab || "", [$templates, $scriptureSettings])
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

    // drawn like a slide of a show, so the background looks the way it does on the screen
    $: preview = words ? getPreview(words, settings) : null
    function getPreview({ items, values }: NonNullable<typeof words>, templateSettings: typeof settings) {
        const background = getTemplateBackground(templateSettings)
        const layoutSlides = [{ id: "verse", ...(background ? { background: "background" } : {}) }] as SlideData[]
        const slide = { group: null, color: null, notes: "", settings: { color: templateSettings?.backgroundColor }, items, customDynamicValues: values }
        const show = { settings: { activeLayout: "verse" }, reference: { type: "scripture" }, slides: { verse: slide }, layouts: { verse: { slides: layoutSlides } }, media: background ? { background } : {} } as unknown as Show

        return { show, layoutSlides }
    }
</script>

<div class="background">
    {#if isShared}
        <p class="for"><T id="present.shared_template" /></p>
    {:else}
        <BackgroundTools isScripture {disabled}>
            <p class="for"><T id="present.for_scripture" /></p>
            <div class="big">
                {#if preview}<BackgroundPicture {preview} />{/if}
            </div>
        </BackgroundTools>
    {/if}
</div>

<style>
    .background {
        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: hidden auto;
    }

    .for {
        flex-shrink: 0;
        padding: 9px 14px 7px;
        white-space: normal;
        font-size: 0.85em;
    }
    .big {
        position: relative;
        flex: 1 0 90px;
        margin: 0 14px;
    }
</style>
