<script lang="ts">
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { createFromButton } from "../main/popups/createShow/newItem"

    export let name = ""
</script>

<div class="newItems">
    <MaterialButton variant="contained" icon="song" style="padding: 9px 18px;" on:click={() => createFromButton("song", name)}>
        <T id="new.song" />
    </MaterialButton>
    <MaterialButton variant="contained" icon="presentation" style="padding: 9px 18px;" on:click={() => createFromButton("presentation", name)}>
        <T id="new.presentation" />
    </MaterialButton>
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
