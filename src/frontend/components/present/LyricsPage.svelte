<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { dictionary, groups, textEditZoom } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getNormalizedKey } from "../../utils/shortcuts"
    import { getGlobalGroup } from "../helpers/show"
    import { isPartName } from "./songActions"
    import { countWrittenParts, getNameLines, readPage, type SongPage } from "./songPage"

    export let value: string
    /** the song before anything was typed */
    export let original: SongPage
    export let placeholder = ""
    export let disabled = false
    export let autofocus = false
    /** the letter case the song is shown in: "uppercase", "lowercase", or "" for as typed */
    export let letters = ""

    const dispatch = createEventDispatcher<{ edit: null; pasted: null; find: null; save: null }>()

    let textareaElem: HTMLTextAreaElement | undefined
    onMount(() => {
        if (autofocus) textareaElem?.focus({ preventScroll: true })

        document.addEventListener("selectionchange", findCursorLine)
        return () => document.removeEventListener("selectionchange", findCursorLine)
    })

    // the cursor is placed by the letters of the field, so a part name is drawn with the same letters while the cursor is in it
    let cursorLine = -1
    function findCursorLine() {
        const inField = !!textareaElem && document.activeElement === textareaElem
        cursorLine = inField ? textareaElem!.value.slice(0, textareaElem!.selectionStart).split("\n").length - 1 : -1
    }

    function paste() {
        // the textarea has the new text after this
        requestAnimationFrame(() => dispatch("pasted"))
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            // only leave the page, and don't clear what is on screen
            e.stopPropagation()
            textareaElem?.blur()
            return
        }

        const ctrlKey = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey ? getNormalizedKey(e) : ""
        if (ctrlKey === "f") {
            e.preventDefault()
            dispatch("find")
        } else if (ctrlKey === "s") {
            // the song is saved right after this
            dispatch("save")
        }
    }

    const MIN_ZOOM = 6
    const MAX_ZOOM = 24
    function wheel(e: WheelEvent) {
        if (!e.ctrlKey && !e.metaKey) return
        e.preventDefault()
        textEditZoom.set(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, $textEditZoom + (e.deltaY < 0 ? 1 : -1))))
    }

    // the page is drawn behind the typed text, as a text field can't have any colors
    interface PageLine {
        text: string
        isName: boolean
        color: string
        times: number
        faded: boolean
    }
    $: lines = [$groups, $dictionary] && getLines(value, original)
    function getLines(text: string, song: SongPage): PageLine[] {
        const nameLines = getNameLines(text, isPartName)
        const times = countWrittenParts(text, readPage(text, song, isPartName), isPartName)

        const textLines = text.split("\n")
        // words before the first name are also a part
        const firstLine = textLines.findIndex((line) => line.trim())
        let part = firstLine < 0 || nameLines[firstLine] ? -1 : 0

        return textLines.map((line, i) => {
            const isName = nameLines[i]
            if (isName) part++

            const group = isName ? $groups[getGlobalGroup(line.trim().replace(/^\[|\]$|:$/g, ""))] : null
            return { text: line, isName, color: group?.color || "", times: isName ? times[part] || 0 : 0, faded: line.trim() === "—" || /^\[#\d+/.test(line.trim()) }
        })
    }

    $: timesText = translateText("present.sung_times", $dictionary)
</script>

<div class="page" class:disabled style="font-size: {$textEditZoom / 10}em; --letters: {letters || 'none'};" on:wheel={wheel}>
    <div class="scroll">
        <div class="text" aria-hidden="true">
            {#each lines as { text, isName, color, times, faded }, i}
                <div class:isName class:faded class:cursor={i === cursorLine} style={color ? `--color: ${color};` : ""}>
                    {text || "\u200b"}{#if times > 1}<span class="times">{timesText.replace("{}", String(times))}</span>{/if}
                </div>
            {/each}
        </div>

        <!-- as high as the text behind it, so they always scroll together -->
        <textarea bind:this={textareaElem} class="edit context #editbox_text" {placeholder} aria-label={translateText("present.lyrics", $dictionary)} spellcheck="false" bind:value on:input={() => dispatch("edit")} on:paste={paste} on:keydown={keydown} on:focus on:focus={findCursorLine} on:blur on:blur={findCursorLine} {disabled} />
    </div>
</div>

<style>
    .page {
        flex: 1;
        min-height: 90px;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        overflow: hidden auto;
    }
    .page:focus-within {
        border-color: var(--secondary);
    }

    .scroll {
        position: relative;
        display: grid;
        min-height: 100%;
    }

    .text,
    textarea {
        grid-area: 1 / 1;

        width: 100%;
        margin: 0;
        padding: 14px 20px 40px;

        font: inherit;
        line-height: 1.45;
        letter-spacing: normal;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        border: none;
        text-transform: var(--letters);
    }

    .text {
        pointer-events: none;
    }

    textarea {
        position: relative;
        display: block;
        height: 100%;

        color: transparent;
        caret-color: var(--text);
        background: none;
        outline: none;
        resize: none;
        overflow: hidden;
        user-select: text;
    }
    textarea::placeholder {
        text-transform: none;
        color: var(--text);
        opacity: 0.35;
    }

    .isName {
        color: color-mix(in srgb, var(--color, var(--secondary)) 60%, var(--text));
        /* bold letters are wider, and would not be in the same place as the typed text */
        -webkit-text-stroke: 0.45px currentcolor;
    }
    .isName:not(.cursor),
    .times {
        text-transform: none;
    }
    .faded {
        opacity: 0.4;
    }

    .times {
        position: absolute;
        margin-inline-start: 0.6em;

        font-size: 0.8em;
        line-height: 1.8;
        white-space: nowrap;
        color: var(--text);
        opacity: 0.7;
        -webkit-text-stroke: 0;
    }

    .disabled {
        opacity: 0.7;
    }
</style>
