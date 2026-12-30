<script lang="ts">
    import { onDestroy } from "svelte"
    import { activeScripture, dictionary, selected } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { canAddToService } from "../../service/openService"
    import type { FoundPlace } from "../bibleSearch"
    import { addPlacesToService, openBiblePage } from "../openBible"
    import { toReference } from "../verseList"
    import { getNote, isSelection } from "./placeCards"

    export let found: FoundPlace

    $: isSelected = isSelection(found.refs, $activeScripture.reference)
    $: ownNote = getNote(found.place)
    $: note = ownNote ? translateText(ownNote, $dictionary, [String(found.place.part)]) : found.place.note

    function open(e: MouseEvent) {
        const reference = toReference(found.refs)
        if (!reference) return

        // the arrow keys and space should step through the verses
        ;(e.currentTarget as HTMLElement).blur()
        selected.set({ id: "scripture", data: [] })
        openBiblePage({ reference })
    }

    // long enough to see it, and to not add it again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null
    async function add() {
        if (isAdded || !(await addPlacesToService([found.refs]))) return
        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)
    }
    onDestroy(() => {
        if (addedTimeout) clearTimeout(addedTimeout)
    })
</script>

<div class="card" class:isSelected>
    <button class="open" on:click={open}>
        <span class="head" dir="auto">
            <span class="name">{found.name}</span>
            <span class="note">{note}</span>
        </span>
        <span class="words" dir="auto">{found.text}</span>
    </button>

    <!-- a button that is off has no title -->
    <span class="add" data-title={translateText($canAddToService ? "context.addToProject" : "bible.no_service", $dictionary)}>
        <MaterialButton variant="outlined" style="width: 31px;height: 31px;padding: 0;background: var(--primary);" disabled={!$canAddToService} on:click={add}>
            <Icon id={isAdded ? "check" : "add"} />
        </MaterialButton>
    </span>
</div>

<style>
    .card {
        display: flex;
        align-items: center;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
    }
    .card:hover {
        background-color: color-mix(in srgb, var(--text) 4%, var(--primary-darkest));
    }
    .card.isSelected {
        outline: 2px solid var(--secondary);
        outline-offset: -1px;
    }

    .open {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 4px;
        min-width: 0;

        padding: 10px 12px;

        font: inherit;
        text-align: start;
        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }
    .open:focus-visible {
        outline: 2px solid var(--secondary);
        border-radius: 5px;
    }

    .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0 10px;
        max-width: 100%;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    .name {
        font-size: 0.95em;
        font-weight: bold;
    }
    .note {
        font-size: 0.85em;
        color: var(--secondary);
    }
    .words {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        overflow: hidden;

        font-size: 0.85em;
        line-height: 1.45;
        white-space: normal;
        overflow-wrap: anywhere;
        opacity: 0.85;
    }

    .add {
        flex-shrink: 0;
        margin-inline-end: 12px;
    }
</style>
