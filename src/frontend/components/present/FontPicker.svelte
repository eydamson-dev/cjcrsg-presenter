<script lang="ts">
    import { createEventDispatcher, onMount, tick } from "svelte"
    import type { DropdownOptions } from "../../../types/Input"
    import type { CustomFont } from "../../../types/Show"
    import { customFonts, dictionary, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getFontName, getSystemFontsList, mergeCustomFonts } from "../helpers/fonts"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { addRecent } from "./textColors"
    import { toolWindow } from "./ToolColor.svelte"

    export let value: string
    export let showFonts: CustomFont[] = []
    export let disabled = false
    /** the list opens over the page, and is not cut off by what is around it */
    export let floating = false

    const dispatch = createEventDispatcher<{ change: string }>()

    let systemFonts: DropdownOptions = []
    onMount(async () => (systemFonts = await getSystemFontsList()))
    $: allFonts = mergeCustomFonts(systemFonts, [...$customFonts, ...showFonts])

    let search = ""
    $: found = search.trim() ? allFonts.filter(({ label }) => label.toLowerCase().includes(search.trim().toLowerCase())) : allFonts

    // the one in use is always listed
    $: recentNames = addRecent($special.recentFonts, value, 4)
    $: recent = search.trim() ? [] : recentNames.map((name) => allFonts.find((font) => font.label === name) || { label: name, value: getFontName(name), style: `font-family: ${getFontName(name)};` })

    let elem: HTMLElement | undefined
    let searchElem: HTMLInputElement | undefined
    let isOpen = false
    let buttonElem: HTMLButtonElement
    const float = (node: HTMLElement) => (floating ? toolWindow(node, { anchor: buttonElem, close: () => (isOpen = false) }) : undefined)
    async function toggle() {
        isOpen = !isOpen
        search = ""
        if (!isOpen) return
        await tick()
        searchElem?.focus()
    }

    function select(name: string) {
        special.update((a) => ({ ...a, recentFonts: addRecent(addRecent(a.recentFonts, value), name) }))
        dispatch("change", getFontName(name))
        isOpen = false
    }

    function mousedown(e: MouseEvent) {
        if (isOpen && !elem?.contains(e.target as Node)) isOpen = false
    }

    function keydown(e: KeyboardEvent) {
        // don't clear or change what is on screen
        e.stopPropagation()

        if (e.key === "Escape") isOpen = false
        else if (e.key === "Enter" && search.trim() && found[0]) select(found[0].label)
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            const items = [searchElem!, ...(elem?.querySelectorAll<HTMLElement>(".item") || [])]
            const index = items.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)
            items[Math.max(0, Math.min(items.length - 1, index))]?.focus()
            e.preventDefault()
        }
    }
</script>

<svelte:window on:mousedown={mousedown} />

<div class="control fontControl" bind:this={elem}>
    <span class="label"><T id="present.font" /></span>
    <button type="button" class="selected" class:isOpen bind:this={buttonElem} style="font-family: {getFontName(value)};" aria-haspopup="listbox" aria-expanded={isOpen} {disabled} on:mousedown|preventDefault on:click={toggle}>
        <span>{value}</span>
        <i />
    </button>

    {#if isOpen}
        <div class="menu" class:floating role="none" use:float on:keydown={keydown}>
            <input bind:this={searchElem} bind:value={search} type="text" placeholder={translateText("present.search_fonts", $dictionary)} />

            <div class="fonts" role="listbox">
                {#if recent.length}
                    <span class="title"><T id="present.used_recently" /></span>
                    {#each recent as font}
                        <button type="button" class="item" class:active={font.label === value} role="option" aria-selected={font.label === value} style={font.style} on:click={() => select(font.label)}>
                            <span>{font.label}</span>
                            {#if font.label === value}<Icon id="check" size={0.9} white />{/if}
                        </button>
                    {/each}
                    <hr />
                    <span class="title"><T id="present.all_fonts" /></span>
                {/if}

                {#each found as font (font.label)}
                    <button type="button" class="item" class:active={search.trim() && font.label === value} role="option" aria-selected={font.label === value} style={font.style} on:click={() => select(font.label)}>
                        <span>{font.label}</span>
                        {#if font.label === value}<Icon id="check" size={0.9} white />{/if}
                    </button>
                {:else}
                    <span class="title"><T id="empty.search" /></span>
                {/each}
            </div>
        </div>
    {/if}
</div>

<style>
    .control {
        position: relative;
        flex: 1;
        min-width: var(--font-min-width, 150px);
        max-width: 420px;

        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }

    .selected {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;

        height: 32px;
        padding: 0 10px;

        font-size: 0.95em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    .selected.isOpen {
        border-color: var(--secondary);
    }
    .selected:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .selected span,
    .item span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    i {
        border: 4px solid transparent;
        border-top: 5px solid var(--text);
        border-bottom: none;
        opacity: 0.7;
    }

    .menu {
        position: absolute;
        top: calc(100% + 3px);
        inset-inline-start: 0;
        z-index: 300;

        width: max(100%, 260px);
        padding: 8px 0 0;

        background-color: var(--primary);
        border: 2px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 6px 20px rgb(0 0 0 / 0.5);
        overflow: hidden;
    }

    .menu.floating {
        position: fixed;
        display: flex;
        flex-direction: column;
        width: 340px;
    }
    .menu.floating .fonts {
        min-height: 0;
    }

    .menu input {
        display: block;
        width: calc(100% - 16px);
        margin: 0 8px 6px;
        padding: 7px 9px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        user-select: text;
    }

    .fonts {
        max-height: min(340px, 45vh);
        overflow-y: auto;
        padding-bottom: 6px;
    }

    .title {
        display: block;
        padding: 5px 12px 3px;
        font-size: 0.75em;
        opacity: 0.75;
    }

    hr {
        margin: 6px 0;
        border: none;
        border-top: 1px solid var(--primary-lighter);
    }

    .item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;

        width: 100%;
        height: 32px;
        padding: 0 12px;

        text-align: start;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;

        /* don't load fonts that can't be seen yet */
        content-visibility: auto;
        contain-intrinsic-size: auto 32px;
    }
    .item:hover,
    .item:focus-visible {
        background-color: var(--focus);
    }
    .item.active {
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    .item.active :global(svg) {
        fill: currentColor;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .label {
            display: none;
        }
    }
</style>
