<script lang="ts" context="module">
    import { get } from "svelte/store"
    import { activePopup } from "../../stores"

    const MARGIN = 14
    const GAP = 6

    /** A small window under its button, over everything around it. Escape and a click outside close it. */
    export function toolWindow(node: HTMLElement, options: { anchor: HTMLElement; close: () => void }) {
        const { anchor, close } = options

        function place() {
            const scrolled = node.scrollTop
            node.style.left = "0px"
            node.style.top = "0px"
            node.style.maxHeight = "none"

            // where 0, 0 is, as something around it might move that
            const zero = node.getBoundingClientRect()
            const button = anchor.getBoundingClientRect()
            const area = (anchor.closest(".center") || document.body).getBoundingClientRect()

            // wider than the middle of a small window: it can go over the sides
            const [start, end] = node.offsetWidth <= area.width - MARGIN * 2 ? [area.left, area.right] : [0, window.innerWidth]
            const left = Math.max(start + MARGIN, Math.min(button.left, end - MARGIN - node.offsetWidth))

            node.style.left = `${left - zero.left}px`
            node.style.top = `${button.bottom + GAP - zero.top}px`
            node.style.maxHeight = `${Math.max(120, area.bottom - button.bottom - GAP * 2)}px`
            node.scrollTop = scrolled
        }

        function shut() {
            // a value that is being typed is stored when its field is left
            if (node.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
            close()
        }

        function mousedown(e: MouseEvent) {
            const target = e.target as HTMLElement
            if (get(activePopup) || target.closest?.(".popup, .contextMenu")) return
            if (!node.contains(target) && !anchor.contains(target)) shut()
        }

        function keydown(e: KeyboardEvent) {
            if (get(activePopup) || e.key !== "Escape") return
            // only close the window, and don't clear what is on screen
            e.stopImmediatePropagation()
            e.preventDefault()
            shut()
        }

        function scrolled(e: Event) {
            if (!node.contains(e.target as Node)) place()
        }

        place()
        const observer = new ResizeObserver(place)
        observer.observe(node)
        window.addEventListener("mousedown", mousedown, true)
        window.addEventListener("keydown", keydown, true)
        window.addEventListener("scroll", scrolled, true)
        window.addEventListener("resize", place)

        return {
            destroy() {
                observer.disconnect()
                window.removeEventListener("mousedown", mousedown, true)
                window.removeEventListener("keydown", keydown, true)
                window.removeEventListener("scroll", scrolled, true)
                window.removeEventListener("resize", place)
            }
        }
    }
</script>

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import ColorPalette from "./ColorPalette.svelte"
    import ToolSlider from "./ToolSlider.svelte"

    // a small button with the color, that opens all the colors

    /** "#1862AB", or an older gradient */
    export let color: string
    /** null when it has none */
    export let strength: number | null = null
    /** the key of what the color is for */
    export let name: string
    export let disabled = false

    const dispatch = createEventDispatcher<{ color: string; strength: number }>()

    let button: HTMLButtonElement
    let opened = false
    $: if (disabled) opened = false
</script>

<div class="toolColor">
    <span class="label"><T id="edit.color" /></span>
    <button type="button" class="color" class:opened bind:this={button} aria-label="{translateText(name, $dictionary)}: {translateText('edit.color', $dictionary)}" aria-expanded={opened} {disabled} on:mousedown|preventDefault on:click={() => (opened = !opened)}>
        <span class="swatch" style="background: {color};" />
        <i />
    </button>
</div>

{#if opened}
    <div class="floatWindow" use:toolWindow={{ anchor: button, close: () => (opened = false) }}>
        <ColorPalette value={color} onlyAll on:change={(e) => dispatch("color", e.detail)}>
            {#if strength !== null}
                <div class="strength">
                    <ToolSlider label="present.strength" unit="%" value={strength} min={0} max={100} on:input={(e) => dispatch("strength", e.detail)} />
                </div>
            {/if}
        </ColorPalette>
    </div>
{/if}

<style>
    .toolColor {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .label {
        font-size: 0.72em;
        opacity: 0.8;
        white-space: nowrap;
    }

    .color {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        width: 48px;
        height: 32px;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    .color.opened {
        border-color: var(--secondary);
    }
    .color:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .swatch {
        width: 22px;
        height: 18px;
        border: 1px solid rgb(128 128 128 / 0.5);
        border-radius: 3px;
    }
    i {
        border: 4px solid transparent;
        border-top: 5px solid var(--text);
        border-bottom: none;
        opacity: 0.7;
    }

    .floatWindow {
        position: fixed;
        z-index: 20;
        width: 290px;
        overflow: hidden auto;
        padding: 10px 12px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    .floatWindow :global(.palette) {
        padding: 0;
        background: none;
        border: none;
    }
    .strength {
        margin-top: 10px;
    }
</style>
