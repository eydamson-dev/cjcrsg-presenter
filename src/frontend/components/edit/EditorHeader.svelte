<script lang="ts">
    import { activeEdit, effects, overlays, scenes, templates } from "../../stores"
    import { getFileName } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { closeEditor } from "./editorPage"

    $: type = $activeEdit.type || "show"
    $: id = $activeEdit.id || ""

    $: name = type === "overlay" ? $overlays[id]?.name : type === "template" ? $templates[id]?.name : type === "scene" ? $scenes[id]?.name : type === "effect" ? $effects[id]?.name : type === "camera" ? $activeEdit.data?.name : getFileName(id)
</script>

<div class="header">
    <MaterialButton id="closeEditor" variant="outlined" icon="back" style="padding: 5px 12px;" on:click={closeEditor}>
        <T id="actions.back" />
    </MaterialButton>

    {#if type === "show"}
        <!-- the name is below -->
        <span class="label"><T id="present.all_tools" /></span>
    {:else}
        <span class="label"><T id="menu.edit" /></span>
        <p class="itemName" data-title={name || ""}>{name || "—"}</p>
    {/if}
</div>

<style>
    .header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px 6px 8px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .label {
        margin-inline-start: 8px;
        font-weight: 600;
        opacity: 0.7;
    }

    .itemName {
        flex: 1;
        font-weight: 600;
    }
</style>
