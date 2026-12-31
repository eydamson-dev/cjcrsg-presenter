<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import type { Show, SlideData } from "../../../types/Show"
    import { activePopup, cachedShowsData, categories, formatNewShow, groupNumbers, groups, outputs, selected, showsCache, special, splitLines, styles, templates } from "../../stores"
    import { newToast } from "../../utils/common"
    import { getAccess } from "../../utils/profile"
    import { clone } from "../helpers/array"
    import { allOutputsHasStyleTemplate, getFirstActiveOutput } from "../helpers/output"
    import { getCachedShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import { getDropWords } from "../helpers/templateDrop"
    import DropArea from "../system/DropArea.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import { openLyricsSearch } from "../main/popups/SearchLyrics.svelte"
    import { getPlainEditorText } from "../show/getTextEditor"
    import { getItemText } from "../edit/scripts/textStyle"
    import { addFoundLyrics } from "../show/lyrics/foundLyrics"
    import { getLinesPerSlide, hasMultipleTextboxes } from "../show/lyrics/lyricsText"
    import { createLyrics, hasTemporaryName } from "../show/lyrics/newLyrics"
    import { translateText } from "../../utils/language"
    import BackgroundPicture from "./BackgroundPicture.svelte"
    import BackgroundTools from "./BackgroundTools.svelte"
    import { editTemplate, openTemplateWindow, setSongTemplate } from "./chooseTemplate"
    import type { CommonChange } from "./commonTools"
    import CommonTools from "./CommonTools.svelte"
    import { setToolsHidden, toolsHidden } from "./foldedTools"
    import ItemHeader from "./ItemHeader.svelte"
    import LyricsPage from "./LyricsPage.svelte"
    import { beforeSongBackground } from "./backgroundTarget"
    import { getBackgroundMedia, getSlideBackground, type SlideBackground } from "./slideBackground"
    import { writeOutParts, changeLinesPerSlide, changeSongBox, changeSongStyle, changeSongWithTool, cleanUpSong, getFirstTextItem, getSongBox, isPartName, setSongPage, unlockSong } from "./songActions"
    import SongOrder from "./SongOrder.svelte"
    import SongTools from "./SongTools.svelte"
    import { readSong, writePage, type SongPage } from "./songPage"
    import TemplateButton from "./TemplateButton.svelte"
    import { canChangeTemplate } from "./templateBackgrounds"
    import TextControls from "./TextControls.svelte"
    import ToolTabs from "./ToolTabs.svelte"
    import { isTextItem, readTextStyles, type TextChange } from "./textStyles"
    import { autoSizeChange } from "./textTools"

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
    onDestroy(beforeSongBackground(showId, save))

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

    // TEMPLATE

    $: templateId = currentShow?.settings?.template || ""
    function chooseTemplate() {
        save()
        openTemplateWindow("song", templateId, (value) => changeSong(() => setSongTemplate(showId, value)))
    }

    $: dropWords = getDropWords($selected.id, "song")

    // BACKGROUND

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

    // COMMON

    $: songBox = getSongBox(showId, currentShow)
    // a slide with words shows the most
    $: wordsSlide = layoutSlides.findIndex((slide: SlideData) => !slide.disabled && currentShow?.slides?.[slide.id]?.items?.some((item) => isTextItem(item) && getItemText(item).trim()))

    // how it was when the tab was opened, for Size and Reset
    let openedSlides: Show["slides"] | undefined
    let openedStyle = ""

    const changeBox = (change: CommonChange) => changeSong(() => changeSongBox(showId, change, openedSlides))

    // TABS

    let tab = "words"
    // a song without words has no slide to put a background on
    $: if (isEmpty) tab = "words"
    $: tabs = { words: { name: "edit.text", icon: "text" }, background: { name: "preview.background", icon: "image", disabled: isEmpty }, common: { name: "present.common", icon: "options", disabled: isEmpty } }

    function openTab(id: string) {
        if (id === tab) return
        // the words are stored before the background can change, and the page is made again from them
        if (blurTimeout) clearTimeout(blurTimeout)
        save()
        isTyping = false
        if (id === "words") loadPage()
        if (id === "common") {
            openedSlides = clone($showsCache[showId]?.slides)
            openedStyle = getSongBox(showId)?.style || ""
        }
        tab = id
    }

    // OTHER VIEWS

    let orderOpened = false
    $: if (isEmpty) orderOpened = false

    let showOptions = false

    function searchLyrics() {
        const name = currentShow?.name || ""
        openLyricsSearch(hasTemporaryName(name) ? "" : name, (found) => addFoundLyrics(showId, found))
    }

    const getPlaceholder = () => {
        const line = translateText("create_show.quick_lyrics_example_text")
        const part = (id: string) => translateText(`groups.${id}`)
        return `${part("verse")} 1\n${line} 1\n${line} 2\n\n${line} 3\n${line} 4\n\n${part("chorus")}\n${line} 1\n${line} 2`
    }
</script>

<ItemHeader {showId} isSong disabled={isLocked} {save} />

<div class="tabs">
    <ToolTabs {tabs} active={tab} folded={$toolsHidden} on:press={(e) => openTab(e.detail)} on:fold={(e) => setToolsHidden(e.detail)} />
</div>

{#if tab === "common"}
    <div class="common">
        {#if isLocked}
            <div class="hint line locked">
                <span><T id={isReadOnly ? "profile.locked" : "show.locked"} /></span>
                {#if !isReadOnly}<button type="button" on:click={() => unlockSong(showId)}><T id="preview.unlock" /></button>{/if}
            </div>
        {/if}

        {#if !$toolsHidden}
            <div class="commonArea">
                <CommonTools style={songBox?.style} opened={openedStyle} kind="song" disabled={isLocked || !songBox} on:change={(e) => changeBox(e.detail)} />

                {#if overriddenBy}
                    <p class="note"><T id={overriddenBy} /></p>
                {/if}
            </div>
        {/if}

        <div class="hint line">
            <span><T id="present.for_song" /></span>
        </div>

        <div class="big">
            <BackgroundPicture {showId} index={wordsSlide < 0 ? firstSlide : wordsSlide} />
        </div>
    </div>
{:else if tab === "background"}
    <div class="background">
        <!-- above the tools, so it says why they are off also without a picture -->
        {#if isLocked}
            <div class="hint line locked">
                <span><T id={isReadOnly ? "profile.locked" : "show.locked"} /></span>
                {#if !isReadOnly}<button type="button" on:click={() => unlockSong(showId)}><T id="preview.unlock" /></button>{/if}
            </div>
        {/if}

        <BackgroundTools {showId} layout="song" disabled={isLocked} folded={$toolsHidden} let:index>
            <div class="hint line">
                <span><T id="present.for_song" /></span>
            </div>

            <div class="big">
                <DropArea id="item" {...dropWords} disabled={isLocked} file>
                    <BackgroundPicture {showId} {index} />
                </DropArea>
            </div>
        </BackgroundTools>
    </div>
{:else}
    {#if !$toolsHidden}
        <!-- "editTools" keeps the text selected -->
        <div class="tools editTools">
            <TextControls styles={textStyles} {background} showFonts={currentShow?.settings?.customFonts || []} disabled={isLocked || (!styleItem && !isEmpty)} isNew={isEmpty} {linesPerSlide} {canSplit} autoSize={styleItem?.textFit || "none"} on:autoSize={(e) => changeSong(() => changeSongWithTool(showId, autoSizeChange(e.detail), ""))} on:change={(e) => changeStyle(e.detail)} on:lines={(e) => setLines(e.detail)}>
                <TemplateButton label="info.template" {templateId} disabled={isLocked} canEdit={!!$templates && canChangeTemplate(templateId)} on:choose={chooseTemplate} on:edit={() => editTemplate(templateId)} />
            </TextControls>

            {#if styleItem && !isEmpty}
                <SongTools item={styleItem} disabled={isLocked} on:change={(e) => changeSong(() => changeSongWithTool(showId, e.detail.change, e.detail.defaultStyle))} />
            {/if}

            {#if overriddenBy && !isEmpty}
                <p class="note"><T id={overriddenBy} /></p>
            {/if}
        </div>
    {/if}

    <div class="content">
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
                    <!-- typed words are never replaced -->
                    {#if !pageText.trim()}<button type="button" on:click={searchLyrics}><T id="create_show.find_lyrics" /></button>{/if}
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

        <!-- a song without words has no slide for a background, but it can have a template -->
        <DropArea id="item" {...dropWords} disabled={isLocked || (isEmpty && $selected.id !== "template")} file>
            {#if orderOpened && currentShow}
                <SongOrder {showId} show={currentShow} disabled={isLocked} />
            {:else if original}
                <LyricsPage bind:value={pageText} original={original.song} letters={textStyles.letters} placeholder={getPlaceholder()} disabled={isLocked} autofocus={isEmpty} on:edit={typed} on:pasted={pasted} on:save={save} on:find={find} on:focus={() => (isTyping = true)} on:blur={stoppedTyping} />
            {/if}
        </DropArea>
    </div>
{/if}

<style>
    .tabs {
        background-color: var(--primary);
    }

    /* it scrolls when the window is too low for all of it */
    .background {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden auto;
    }
    .common {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding-bottom: 14px;
    }
    /* it scrolls when the window is too low for all of it. Its windows go over what is under it */
    .commonArea {
        position: relative;
        z-index: 10;
        flex: 0 1 auto;
        min-height: 0;
        overflow: hidden auto;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .background .line,
    .common .line {
        flex-shrink: 0;
        margin: 0;
        padding: 9px 14px 7px;
    }
    /* joins the open tab */
    .background .locked,
    .common .locked {
        background-color: var(--primary);
    }
    .big {
        position: relative;
        flex: 1 0 120px;
        margin: 0 14px;
    }
    .big :global(.droparea),
    .big :global(.droparea > .ParentBlock) {
        display: block;
        height: 100%;
    }

    .tools {
        /* the template is on the same line */
        --font-min-width: 100px;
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

    /* the words fill the space, with the box over them */
    .content :global(.droparea) {
        min-height: 0;
        overflow: hidden;
    }
    .content :global(.droparea > .ParentBlock) {
        display: flex;
        flex-direction: column;
        height: 100%;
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
    .hint button:hover {
        text-decoration: underline;
    }

    .options {
        margin-bottom: 8px;
    }
</style>
