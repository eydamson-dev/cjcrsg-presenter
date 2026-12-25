<script lang="ts">
    import type { Show } from "../../../types/Show"
    import { getQuickExample } from "../../converters/txt"
    import { activePopup, activeShow, textEditZoom } from "../../stores"
    import { transposeText } from "../../utils/chordTranspose"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getNormalizedKey } from "../../utils/shortcuts"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import FloatingInputs from "../input/FloatingInputs.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialZoom from "../inputs/MaterialZoom.svelte"
    import WebSearch from "../main/popups/createShow/WebSearch.svelte"
    import { formatText } from "./formatTextEditor"
    import { getPlainEditorText } from "./getTextEditor"
    import LyricsBar from "./lyrics/LyricsBar.svelte"
    import { getLinesPerSlide, hasMultipleTextboxes, setLinesPerSlide } from "./lyrics/lyricsText"
    import { createLyrics, renameSong } from "./lyrics/newLyrics"
    import HighlightedNotes from "./tools/HighlightedNotes.svelte"

    export let currentShow: Show | undefined

    let text = ""
    $: if (currentShow) text = getPlainEditorText("", false, itemIndex)

    $: hasLockedSlide = Object.values(currentShow?.slides || {}).some((a) => a?.locked)
    $: isLocked = currentShow?.locked || hasLockedSlide
    $: if (isLocked) newToast("output.state_locked")

    $: showId = $activeShow?.id || ""
    $: isEmpty = !Object.keys(currentShow?.slides || {}).length

    // LYRICS

    function updateText(newText: string) {
        if (newText === text) return

        // find parts, name, etc. the first time lyrics are added
        if (isEmpty) createLyrics(showId, newText)
        else formatText(newText, "", itemIndex)
    }

    function changeLinesPerSlide(count: number) {
        const newText = setLinesPerSlide(getPlainEditorText(), count)
        formatText(newText)
    }

    // WEB SEARCH

    let searching = false
    $: if (showId) searching = false

    function addFoundLyrics(e: any) {
        searching = false

        const data = e.detail || {}
        if (!data.lyrics) return

        const metadata: string[] = []
        if (data.title) metadata.push(`Title=${data.title}`)
        if (data.artist) metadata.push(`Artist=${data.artist}`)
        const intro = metadata.length ? `${metadata.join("\n")}\n\n` : ""

        createLyrics(showId, intro + data.lyrics, (data.source || "").toLowerCase())
    }

    // item index
    let itemIndex = 0

    $: maxTextboxes = Object.values(currentShow?.slides || {}).reduce((max, slide) => {
        const count = (slide?.items || []).reduce((c, item) => c + ((item?.type || "text") === "text" || item?.lines ? 1 : 0), 0)
        return Math.max(max, count)
    }, 0)

    $: if (itemIndex > maxTextboxes) itemIndex = 0

    function increaseItemIndex() {
        if (itemIndex < maxTextboxes) itemIndex++
    }
    function decreaseItemIndex() {
        if (itemIndex > 0) itemIndex--
    }

    // Ctrl+F in shortcuts.ts does not get triggered when a text input is active, so we trigger from here as well
    function keydown(e: any) {
        if (e.shiftKey || e.altKey) return

        const ctrlKey = e.ctrlKey || e.metaKey ? getNormalizedKey(e) : ""

        if (ctrlKey === "f") activePopup.set("find_replace")
    }

    // transpose chords
    function transposeUp() {
        formatText(transposeText(text, 1))
    }
    function transposeDown() {
        formatText(transposeText(text, -1))
    }

    $: showHasChords = Object.values(currentShow?.slides || {}).some((a) => a?.items?.some((a) => a.lines?.some((a) => a.chords)))
</script>

{#if currentShow && itemIndex === 0}
    <LyricsBar name={currentShow.name} {isEmpty} linesPerSlide={getLinesPerSlide(text)} canSplit={!hasMultipleTextboxes(text)} disabled={isLocked} on:rename={(e) => renameSong(showId, e.detail)} on:lines={(e) => changeLinesPerSlide(e.detail)} on:search={() => (searching = true)} />
{/if}

{#if searching}
    <div class="search">
        <MaterialButton icon="back" title="actions.back" on:click={() => (searching = false)}>
            <T id="actions.back" />
        </MaterialButton>
        <WebSearch query={currentShow?.name || ""} on:update={addFoundLyrics} />
    </div>
{:else}
    {#key showId}
        <HighlightedNotes class="context #editbox_text" disabled={isLocked} style="padding: 30px;padding-bottom: 60px;scroll-padding-bottom: 60px;font-size: {$textEditZoom / 8}em;" placeholder={getQuickExample()} value={text} autofocus={isEmpty} on:change={(e) => updateText(e.detail)} on:pasted={(e) => isEmpty && updateText(e.detail)} on:keydown={keydown} />
    {/key}
{/if}

<FloatingInputs side="left">
    {#if showHasChords && itemIndex === 0}
        <MaterialButton on:click={transposeUp} title="edit.transpose_up">
            <Icon id="arrow_up" size={1.3} white />
        </MaterialButton>
        <MaterialButton on:click={transposeDown} title="edit.transpose_down">
            <Icon id="arrow_down" size={1.3} white />
        </MaterialButton>
    {/if}

    <MaterialZoom hidden={showHasChords && itemIndex === 0} columns={$textEditZoom / 10} min={0.5} max={2} defaultValue={1} addValue={-0.1} on:change={(e) => textEditZoom.set(e.detail * 10)} />
</FloatingInputs>

{#if maxTextboxes > 1}
    <FloatingInputs side="right">
        <MaterialButton disabled={itemIndex <= 0} on:click={decreaseItemIndex} title="media.previous">
            <Icon id="remove" size={1.1} white />
        </MaterialButton>
        <MaterialButton on:click={() => (itemIndex = 0)} title={itemIndex > 0 ? "actions.reset" : ""} style="min-width: 45px;">
            <span style="font-size: 0.85em;opacity: 0.8;font-weight: 500;">
                {itemIndex === 0 ? translateText("category.all") : `#${itemIndex}`}
            </span>
        </MaterialButton>
        <MaterialButton disabled={itemIndex >= maxTextboxes} on:click={increaseItemIndex} title="media.next">
            <Icon id="add" size={1.1} white />
        </MaterialButton>
    </FloatingInputs>
{/if}

<style>
    .search {
        flex: 1;
        min-height: 0;
        overflow-y: auto;

        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        padding: 14px;
    }
</style>
