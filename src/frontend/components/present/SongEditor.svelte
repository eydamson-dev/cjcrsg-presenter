<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import type { Show, SlideData } from "../../../types/Show"
    import { activePopup, cachedShowsData, categories, formatNewShow, groupNumbers, groups, outputs, showsCache, special, splitLines, styles, templates } from "../../stores"
    import { newToast } from "../../utils/common"
    import { getAccess } from "../../utils/profile"
    import { clone } from "../helpers/array"
    import { allOutputsHasStyleTemplate, getFirstActiveOutput } from "../helpers/output"
    import { getCachedShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import WebSearch from "../main/popups/createShow/WebSearch.svelte"
    import { getPlainEditorText } from "../show/getTextEditor"
    import { getLinesPerSlide, hasMultipleTextboxes } from "../show/lyrics/lyricsText"
    import { createLyrics, hasTemporaryName } from "../show/lyrics/newLyrics"
    import { translateText } from "../../utils/language"
    import BackgroundRow from "./BackgroundRow.svelte"
    import ItemHeader from "./ItemHeader.svelte"
    import LyricsPage from "./LyricsPage.svelte"
    import { getBackgroundMedia, getSlideBackground, type SlideBackground } from "./slideBackground"
    import { writeOutParts, changeLinesPerSlide, changeSongStyle, changeSongWithTool, cleanUpSong, getFirstTextItem, isPartName, setSongBackground, setSongColor, setSongPage, unlockSong } from "./songActions"
    import SongOrder from "./SongOrder.svelte"
    import SongTools from "./SongTools.svelte"
    import { readSong, writePage, type SongPage } from "./songPage"
    import TextControls from "./TextControls.svelte"
    import { readTextStyles, type TextChange } from "./textStyles"

    /** a new editor is created for each song */
    export let showId: string

    $: currentShow = $showsCache[showId]
    $: isEmpty = !Object.keys(currentShow?.slides || {}).length

    const profile = getAccess("shows")
    $: isReadOnly = profile.global === "read" || profile[currentShow?.category || ""] === "read"
    $: isLocked = isReadOnly || !!currentShow?.locked || Object.values(currentShow?.slides || {}).some((slide) => slide?.locked)

    // LYRICS

    // what is on the page, and the stored song it was made from
    let pageText = ""
    let original: { song: SongPage; show: Show } | null = null
    let songText: string | null = null
    let sessionId = ""

    $: if (currentShow) updatePage(getPlainEditorText(showId))
    $: if ([$groupNumbers, $groups]) loadPage()

    function updatePage(newText: string) {
        // the page is already up to date after typing in it
        if (newText === songText) return
        songText = newText
        loadPage()
    }

    function loadPage() {
        if (!currentShow || songText === null) return

        original = { song: readSong(songText), show: clone(currentShow) }
        pageText = writePage(original.song, isPartName, $groupNumbers)
        sessionId = uid(5)
        savedContent = getContent()
        hasTyped = false
    }

    // everything but the measured font sizes, as they are stored whenever a slide is drawn
    let savedContent = ""
    function getContent() {
        const { slides, layouts } = $showsCache[showId] || {}
        return JSON.stringify({ slides, layouts }, (key, value) => (key === "autoFontSize" ? undefined : value))
    }

    const SAVE_DELAY = 700
    let hasTyped = false
    let saveTimeout: NodeJS.Timeout | null = null
    function typed() {
        if (!hasTyped && getContent() !== savedContent) {
            // something else in the song has changed since the last time, such as its background
            original = { song: readSong(songText || ""), show: clone($showsCache[showId]) }
            sessionId = uid(5)
        }
        hasTyped = true

        // a new song gets its name and parts from the whole text
        if (saveTimeout) clearTimeout(saveTimeout)
        saveTimeout = isEmpty ? null : setTimeout(save, SAVE_DELAY)
    }

    function save() {
        if (saveTimeout) clearTimeout(saveTimeout)
        saveTimeout = null
        if (!hasTyped || !original || isLocked) return
        hasTyped = false

        if (isEmpty) {
            createLyrics(showId, writeOutParts(pageText))
            return
        }

        setSongPage(showId, pageText, original, sessionId)
        songText = getPlainEditorText(showId)
        savedContent = getContent()
    }

    // wait for the click that ended the typing, so the words don't move away from the mouse
    const CLICK_TIME = 200
    let isTyping = false
    let blurTimeout: NodeJS.Timeout | null = null
    function stoppedTyping() {
        isTyping = false
        blurTimeout = setTimeout(() => {
            save()
            if (!isEmpty && !isTyping) loadPage()
        }, CLICK_TIME)
    }

    function pasted() {
        if (isEmpty) save()
    }

    onDestroy(() => {
        if (blurTimeout) clearTimeout(blurTimeout)
        save()
    })

    /** Does something with the song that is stored, after storing what is typed. */
    function changeSong(action: (song: SongPage) => void) {
        if (isLocked) return
        save()
        action(readSong(getPlainEditorText(showId)))
    }

    // CONTROLS

    $: styleItem = getFirstTextItem(currentShow)
    $: textStyles = readTextStyles(styleItem)

    $: canSplit = !hasMultipleTextboxes(songText || "")
    $: linesPerSlide = isEmpty ? Number($splitLines) || 0 : getLinesPerSlide(songText || "")
    function setLines(lines: number) {
        // press again to keep the slides the way they are typed
        if (isEmpty) splitLines.set(lines === Number($splitLines) ? 0 : lines)
        else changeSong((song) => changeLinesPerSlide(showId, song, lines))
    }

    const changeStyle = (change: TextChange) => changeSong(() => changeSongStyle(showId, change))

    const cleanUp = () =>
        changeSong((song) => {
            newToast(cleanUpSong(showId, song) ? "present.cleaned_up" : "present.nothing_to_clean")
        })

    function find() {
        save()
        activePopup.set("find_replace")
    }

    // the category or the output can decide what the text looks like
    $: overriddenBy = $templates[$categories[currentShow?.category || ""]?.template || ""] ? "tips.category_template" : [$outputs, $styles] && allOutputsHasStyleTemplate() ? "tips.style_template_active" : ""

    // BACKGROUND

    let backgroundOpened = false
    $: layoutSlides = currentShow ? getCachedShow(showId, currentShow.settings?.activeLayout || "", $cachedShowsData)?.layout || [] : []
    $: firstSlide = Math.max(
        0,
        layoutSlides.findIndex((slide: SlideData) => !slide.disabled)
    )
    $: backgroundMedia = getBackgroundMedia(currentShow, layoutSlides, firstSlide)?.media
    $: styleColor = $styles[getFirstActiveOutput($outputs)?.style || ""]?.background || ""
    $: slideColor = currentShow?.slides?.[layoutSlides[firstSlide]?.id]?.settings?.color || styleColor

    let background: SlideBackground = { type: "color", color: "#000000" }
    $: backgroundKey = JSON.stringify([backgroundMedia?.path || backgroundMedia?.id, slideColor])
    $: if (backgroundKey) loadBackground(backgroundKey)
    async function loadBackground(key: string) {
        const newBackground = await getSlideBackground(currentShow, layoutSlides, firstSlide, styleColor)
        if (key === backgroundKey) background = newBackground
    }

    // OTHER VIEWS

    let orderOpened = false
    $: if (isEmpty) orderOpened = false

    let searching = false
    $: if (!isEmpty) searching = false

    let showOptions = false

    function addFoundLyrics(e: CustomEvent) {
        searching = false

        const data = e.detail || {}
        if (!data.lyrics) return

        const metadata = [data.title && `Title=${data.title}`, data.artist && `Artist=${data.artist}`].filter(Boolean)
        const intro = metadata.length ? `${metadata.join("\n")}\n\n` : ""
        createLyrics(showId, intro + data.lyrics, (data.source || "").toLowerCase())
    }

    const getPlaceholder = () => {
        const line = translateText("create_show.quick_lyrics_example_text")
        const part = (id: string) => translateText(`groups.${id}`)
        return `${part("verse")} 1\n${line} 1\n${line} 2\n\n${line} 3\n${line} 4\n\n${part("chorus")}\n${line} 1\n${line} 2`
    }
</script>

<ItemHeader {showId} isSong disabled={isLocked} {save}>
    {#if !isEmpty}
        <MaterialButton variant="outlined" icon="image" isActive={backgroundOpened} style="padding: 7px 11px;" disabled={isLocked} on:click={() => (backgroundOpened = !backgroundOpened)}><T id="present.background" /></MaterialButton>
    {/if}
</ItemHeader>

<!-- "editTools" keeps the text selected -->
<div class="tools editTools">
    {#if backgroundOpened && !isEmpty && !isLocked}
        <BackgroundRow isSong path={backgroundMedia?.path || backgroundMedia?.id || ""} color={slideColor} on:picture={(e) => changeSong(() => setSongBackground(showId, e.detail))} on:remove={() => changeSong(() => setSongBackground(showId, ""))} on:color={(e) => changeSong(() => setSongColor(showId, e.detail))} />
    {/if}

    <TextControls styles={textStyles} {background} showFonts={currentShow?.settings?.customFonts || []} disabled={isLocked || (!styleItem && !isEmpty)} isNew={isEmpty} {linesPerSlide} {canSplit} on:change={(e) => changeStyle(e.detail)} on:lines={(e) => setLines(e.detail)} />

    {#if styleItem && !isEmpty}
        <SongTools item={styleItem} disabled={isLocked} on:change={(e) => changeSong(() => changeSongWithTool(showId, e.detail.change, e.detail.defaultStyle))} />
    {/if}

    {#if overriddenBy && !isEmpty}
        <p class="note"><T id={overriddenBy} /></p>
    {/if}
</div>

<div class="content">
    {#if searching}
        <div class="hint">
            <button type="button" on:click={() => (searching = false)}>‹ <T id="actions.back" /></button>
        </div>
        <div class="search">
            <WebSearch query={currentShow?.name || ""} on:update={addFoundLyrics} />
        </div>
    {:else}
        <div class="hint">
            {#if isLocked}
                <span><T id={isReadOnly ? "profile.locked" : "show.locked"} /></span>
                {#if !isReadOnly}<button type="button" on:click={() => unlockSong(showId)}><T id="preview.unlock" /></button>{/if}
            {:else if orderOpened}
                <span><T id="present.order_tip" /></span>
                <button type="button" on:click={() => (orderOpened = false)}>‹ <T id="present.edit_words" /></button>
            {:else if isEmpty}
                <span><T id="present.new_song_tip" /></span>
                <div class="links">
                    <button type="button" disabled={hasTemporaryName(currentShow?.name)} data-title={translateText("create_show.search_web")} on:click={() => (searching = true)}><T id="create_show.find_lyrics" /></button>
                    <button type="button" on:click={() => (showOptions = !showOptions)}><T id="create_show.more_options" /></button>
                </div>
            {:else}
                <span><T id="present.type_freely" /></span>
                <div class="links">
                    <button type="button" data-title={translateText("actions.find_replace [Ctrl+F]")} on:click={find}><T id="present.find" /></button>
                    <button type="button" data-title={translateText("present.clean_up_tip")} on:click={cleanUp}><T id="present.clean_up" /></button>
                    <button
                        type="button"
                        on:click={() => {
                            save()
                            orderOpened = true
                        }}><T id="present.change_order" /></button
                    >
                </div>
            {/if}
        </div>

        {#if isEmpty && showOptions}
            <div class="options">
                <MaterialToggleSwitch label="create_show.auto_groups" checked={$special.autoGroups !== false} defaultValue={true} on:change={(e) => special.set({ ...$special, autoGroups: e.detail })} />
                <MaterialToggleSwitch label="create_show.format_new_show" checked={$formatNewShow} defaultValue={false} on:change={(e) => formatNewShow.set(e.detail)} />
            </div>
        {/if}

        {#if orderOpened && currentShow}
            <SongOrder {showId} show={currentShow} disabled={isLocked} />
        {:else if original}
            <LyricsPage bind:value={pageText} original={original.song} placeholder={getPlaceholder()} disabled={isLocked} autofocus={isEmpty} on:edit={typed} on:pasted={pasted} on:save={save} on:find={find} on:focus={() => (isTyping = true)} on:blur={stoppedTyping} />
        {/if}
    {/if}
</div>

<style>
    .tools {
        position: relative;
        z-index: 10;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .note {
        padding: 0 14px 8px;
        white-space: normal;
        font-size: 0.8em;
        opacity: 0.8;
    }

    .content {
        flex: 1;
        min-height: 0;

        display: flex;
        flex-direction: column;
        padding: 8px 14px 14px;
    }

    .hint {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 4px 14px;
        margin-bottom: 7px;
        font-size: 0.85em;
    }
    .hint span {
        white-space: normal;
        opacity: 0.8;
    }
    .links {
        display: flex;
        gap: 14px;
    }

    .hint button {
        flex-shrink: 0;
        font: inherit;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .hint button:hover:not(:disabled) {
        text-decoration: underline;
    }
    .hint button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .options {
        margin-bottom: 8px;
    }

    .search {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
    }
</style>
