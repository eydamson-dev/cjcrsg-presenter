<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import { activePopup, dictionary, theme, themes } from "../../stores"
    import { translateText } from "../../utils/language"
    import { darkenBrightColor, getContrast } from "../helpers/color"
    import Icon from "../helpers/Icon.svelte"
    import type { EditButton } from "./editButtons"

    // The element right after this one is the window of the opened button: it needs the class "toolWindow", and "hidden" when nothing is opened.
    // It's not moved to another place in the page, as the selected text is only kept inside of "editTools".

    export let buttons: EditButton[]
    export let opened = ""
    /** the buttons with something that is changed */
    export let used: { [id: string]: boolean } = {}

    // the light colors of some sections can't be seen on a light background (dark text means a light theme, as in "Icon")
    $: isLightTheme = getContrast($themes[$theme]?.colors?.text || "#ffffff") === "#FFFFFF"

    let row: HTMLElement | undefined
    const getWindow = () => row?.nextElementSibling as HTMLElement | null

    $: if (opened && !buttons.some(({ id }) => id === opened)) opened = ""

    const GAP = 6
    const MARGIN = 14
    function place() {
        const elem = getWindow()
        const button = row?.children[buttons.findIndex(({ id }) => id === opened)]
        const parent = elem?.offsetParent
        if (!elem || !button || !parent) return

        const buttonRect = button.getBoundingClientRect()
        const area = (row!.closest(".center") || document.body).getBoundingClientRect()
        const parentRect = parent.getBoundingClientRect()

        const left = Math.max(area.left + MARGIN, Math.min(buttonRect.left, area.right - MARGIN - elem.offsetWidth))
        elem.style.left = `${left - parentRect.left}px`
        elem.style.top = `${buttonRect.bottom + GAP - parentRect.top}px`

        // only scroll when it has to, as that cuts off the lists that open from the fields
        elem.style.maxHeight = "none"
        elem.style.overflowY = "visible"
        const room = Math.max(120, area.bottom - buttonRect.bottom - GAP * 2)
        if (elem.offsetHeight <= room) return
        elem.style.maxHeight = `${room}px`
        elem.style.overflowY = "auto"
    }

    let observer: ResizeObserver | null = null
    $: observe(opened)
    async function observe(id: string) {
        observer?.disconnect()
        if (!id) return

        await tick()
        const elem = getWindow()
        if (!elem || id !== opened) return
        place()
        observer?.disconnect()
        observer = new ResizeObserver(place)
        observer.observe(elem)
        observer.observe(row!)
    }
    onDestroy(() => observer?.disconnect())

    function mousedown(e: MouseEvent) {
        const target = e.target as HTMLElement | null
        if (!opened || $activePopup || target?.closest?.(".popup, .contextMenu")) return
        if (!row?.contains(target) && !getWindow()?.contains(target)) opened = ""
    }

    function keydown(e: KeyboardEvent) {
        if (!opened || $activePopup || e.key !== "Escape") return
        // only close the window, and don't clear what is on screen
        e.stopImmediatePropagation()
        e.preventDefault()
        opened = ""
    }
</script>

<svelte:window on:mousedown|capture={mousedown} on:keydown|capture={keydown} on:resize={place} />

<!-- the text that is selected in the editor should still be selected -->
<div class="toolButtons" role="none" bind:this={row} on:mousedown|preventDefault>
    {#each buttons as { id, name, icon, iconWhenSmall, color } (id)}
        <button type="button" class:opened={opened === id} class:used={used[id]} class:iconWhenSmall data-title={translateText(name, $dictionary)} aria-expanded={opened === id} on:click={() => (opened = opened === id ? "" : id)}>
            {#if icon}<Icon id={icon} size={0.9} style={color ? `fill: ${isLightTheme ? darkenBrightColor(color) : color};` : ""} white />{/if}
            <span class="name">{translateText(name, $dictionary)}</span>
        </button>
    {/each}
</div>

<style>
    .toolButtons {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
    }

    button {
        display: flex;
        align-items: center;
        gap: 7px;
        height: 28px;
        padding: 0 8px;

        font: inherit;
        font-size: 0.85em;
        white-space: nowrap;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    button:hover {
        background-color: var(--hover);
    }
    button.used {
        box-shadow: inset 0 -2px 0 var(--secondary);
    }
    button.opened {
        border-color: var(--secondary);
    }

    .toolButtons + :global(.toolWindow) {
        position: absolute;
        z-index: 20;
        width: 290px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    .toolButtons + :global(.toolWindow[hidden]) {
        display: none;
    }
    /* there is no room for it on the right side */
    .toolButtons + :global(.toolWindow .picker) {
        left: auto !important;
        right: 0;
        transform: none !important;
    }

    button.iconWhenSmall :global(svg) {
        display: none;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .toolButtons {
            gap: 4px;
        }
        button {
            padding: 0 6px;
        }
        button.iconWhenSmall :global(svg) {
            display: initial;
        }
        .name {
            display: none;
        }
    }
</style>
