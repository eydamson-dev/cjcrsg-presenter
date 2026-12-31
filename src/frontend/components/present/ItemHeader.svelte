<script lang="ts">
    import { tick } from "svelte"
    import { dictionary, redoHistory, refreshEditSlide, scriptureSettings, showsCache, undoHistory } from "../../stores"
    import { translateText } from "../../utils/language"
    import { redo, undo } from "../helpers/history"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getShownName } from "../library/kinds"
    import { hasTemporaryName, renameSong } from "../show/lyrics/newLyrics"
    import ItemMenu from "./ItemMenu.svelte"
    import { isEditingSlides } from "./presentScreen"

    export let showId: string
    export let isSong: boolean
    export let disabled = false
    /** stores anything that is typed but not saved yet */
    export let save: () => void = () => undefined

    $: name = getShownName($showsCache[showId], $showsCache[showId]?.reference?.type, $scriptureSettings.referenceDivider)
    $: isTemporary = hasTemporaryName(name, isSong ? "new.song" : "new.presentation")

    let nameElem: HTMLInputElement | undefined
    function rename() {
        const newName = nameElem?.value.trim() || ""
        if (newName && newName !== name) renameSong(showId, newName)
        else if (nameElem) nameElem.value = isTemporary ? "" : name
    }
    function keydown(e: KeyboardEvent) {
        // don't change what is on screen
        e.stopPropagation()
        if (e.key === "Escape" && nameElem) nameElem.value = isTemporary ? "" : name
        if (e.key === "Escape" || e.key === "Enter") nameElem?.blur()
    }

    async function goBack(action: () => void) {
        // text fields have their own undo while typing in them
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        save()
        await tick()

        action()
        if (isEditingSlides()) refreshEditSlide.set(true)
    }
</script>

<div class="header">
    <span class="label"><T id="menu.edit" /></span>
    <!-- the hidden copy makes the field as wide as the name -->
    <div class="name" data-value={(isTemporary ? "" : name) || name}>
        <input id="name" bind:this={nameElem} value={isTemporary ? "" : name} placeholder={name} aria-label={translateText("show.name", $dictionary)} autocomplete="off" spellcheck="false" {disabled} on:keydown={keydown} on:blur={rename} />
    </div>

    <div class="buttons">
        <slot />

        <div class="history">
            <MaterialButton title="actions.undo" icon="undo" style="padding: 8px;" disabled={!$undoHistory.length} on:click={() => goBack(undo)} />
            <MaterialButton title="actions.redo" icon="redo" style="padding: 8px;" disabled={!$redoHistory.length} on:click={() => goBack(redo)} />
        </div>

        <ItemMenu {showId} {isSong} />
    </div>
</div>

<style>
    .header {
        position: relative;
        z-index: 20;

        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px 6px 14px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .label {
        font-weight: 600;
        opacity: 0.7;
    }

    .name {
        flex: 1;
        display: inline-grid;
        justify-content: start;
        min-width: 90px;
    }
    .name::after,
    .name input {
        grid-area: 1 / 1;
        min-width: 90px;
        max-width: 100%;
        padding: 4px 7px;
        font: inherit;
        font-weight: 600;
    }
    .name::after {
        content: attr(data-value);
        visibility: hidden;
        overflow: hidden;
        white-space: pre;
        border: 1px solid transparent;
    }
    .name input {
        width: 100%;
        color: var(--text);
        background: none;
        border: 1px solid transparent;
        border-radius: 4px;
        text-overflow: ellipsis;
        user-select: text;
    }
    .name input::placeholder {
        color: var(--text);
        opacity: 0.6;
    }
    .name input:hover:not(:disabled) {
        border-color: var(--primary-lighter);
    }
    .name input:focus {
        background-color: var(--primary-darkest);
        border-color: var(--secondary);
        outline: none;
    }

    .buttons {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 6px;
    }
    .history {
        display: flex;
    }
</style>
