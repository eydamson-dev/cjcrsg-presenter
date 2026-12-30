<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { activePopup, contextActive, dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    export let text: string
    export let isWaiting: boolean

    const dispatch = createEventDispatcher<{ find: void; cancel: void }>()

    let field: HTMLTextAreaElement | undefined
    onMount(() => field?.focus())

    function keydown(e: KeyboardEvent) {
        if (e.isComposing || e.key !== "Escape" || $activePopup || $contextActive) return

        // it would also clear the screen
        e.preventDefault()
        e.stopPropagation()
        dispatch("cancel")
    }
</script>

<div class="notes">
    <!-- "edit": the keys typed here do not move the verses on the screen -->
    <textarea class="input edit" dir="auto" placeholder={translateText("bible.notes_placeholder", $dictionary)} bind:this={field} bind:value={text} on:keydown={keydown} />
    <div class="buttons">
        <MaterialButton variant="outlined" style="padding: 6px 14px;" on:click={() => dispatch("cancel")}>
            <T id="actions.cancel" />
        </MaterialButton>
        <MaterialButton variant="contained" style="padding: 6px 14px;" disabled={isWaiting || !text.trim()} on:click={() => dispatch("find")}>
            <T id="bible.find_verses" />
        </MaterialButton>
    </div>
</div>

<style>
    .notes {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .input {
        width: 100%;
        /* ten lines, less in a low window */
        height: min(calc(10 * 1.4em + 18px), 30vh);
        padding: 8px 12px;

        resize: none;
        overflow: hidden auto;

        font: inherit;
        font-size: 0.95em;
        line-height: 1.4;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        outline: none;
    }
    .input:focus {
        border-color: var(--secondary);
    }
    .input::placeholder {
        color: var(--text);
        opacity: 0.4;
    }

    .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
    }
</style>
