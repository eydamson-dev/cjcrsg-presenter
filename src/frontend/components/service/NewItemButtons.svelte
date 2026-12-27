<script lang="ts">
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { KINDS, type ItemKind } from "../library/kinds"
    import { createFromButton } from "../main/popups/createShow/newItem"

    export let name = ""
    /** only the button for this kind, or both */
    export let kind: ItemKind | "" = ""
</script>

<div class="newItems">
    {#each kind ? [kind] : KINDS as item (item)}
        <MaterialButton variant="contained" icon={item} style="padding: 9px 18px;" on:click={() => createFromButton(item, name)}>
            <T id="new.{item}" />
        </MaterialButton>
    {/each}
</div>

<style>
    .newItems {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
        margin-top: 14px;
    }
</style>
