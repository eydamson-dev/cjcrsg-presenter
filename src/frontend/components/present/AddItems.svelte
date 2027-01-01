<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { ItemType } from "../../../types/Show"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import AddOther from "./AddOther.svelte"
    import PictureButton from "./PictureButton.svelte"

    // the buttons that add an item, above the tools

    export let disabled = false

    const dispatch = createEventDispatcher<{ add: { type: ItemType; options?: object }; icon: void }>()
    const add = (type: ItemType, options: object = {}) => dispatch("add", { type, options })

    const BUTTON = "padding: 7px 12px;"
</script>

<div class="add">
    <MaterialButton variant="outlined" icon="text" style={BUTTON} {disabled} on:click={() => add("text")}><T id="present.add_text" /></MaterialButton>
    <PictureButton {disabled} on:picked={(e) => add("media", { src: e.detail })}><T id="present.add_picture" /></PictureButton>
    <MaterialButton variant="outlined" icon="clock" style={BUTTON} {disabled} on:click={() => add("timer")}><T id="present.add_timer" /></MaterialButton>
    <AddOther {disabled} on:add on:icon />
</div>

<style>
    .add {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 9px 14px 2px;
    }

    @media screen and (max-width: 1150px) {
        .add {
            gap: 4px;
        }
        .add > :global(button),
        .add > :global(.addOther button) {
            padding-inline: 5px !important;
            font-size: 0.78em;
        }
        .add > :global(button svg),
        .add > :global(.addOther button svg) {
            display: none;
        }
    }
</style>
