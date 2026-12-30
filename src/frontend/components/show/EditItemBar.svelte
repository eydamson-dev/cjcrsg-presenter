<script lang="ts">
    import type { ProjectShowRef } from "../../../types/Projects"
    import { activeEdit, activePage, effects, overlays } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { getFileName } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"

    export let show: ProjectShowRef

    // the name of the editor for each item that has one. A picture or video has its tools on this page
    const editors = { audio: "audio", overlay: "overlay", effect: "effect", camera: "camera" } as const
    $: type = editors[show.type || ""] as (typeof editors)[keyof typeof editors] | undefined

    const overlayAccess = getAccess("overlays")
    $: isReadOnly = type === "overlay" && (overlayAccess.global === "read" || overlayAccess[$overlays[show.id]?.category || ""] === "read")
    // a microphone is not a file
    $: canEdit = !!type && !isReadOnly && !show.data?.isMic

    $: name = type === "overlay" ? $overlays[show.id]?.name : type === "effect" ? $effects[show.id]?.name : show.name || (type === "camera" ? "" : getFileName(show.id))

    function edit() {
        if (!type) return
        activeEdit.set({ type, id: show.id, items: [], ...(type === "camera" ? { data: { ...show.data, id: show.id, name: show.name } } : {}) })
        activePage.set("edit")
    }
</script>

{#if canEdit}
    <div class="bar">
        <p class="itemName" data-title={name || ""}>{name || "—"}</p>
        <MaterialButton id="editItem" variant="outlined" icon="edit" style="padding: 5px 12px;" on:click={edit}>
            <T id="menu.edit" />
        </MaterialButton>
    </div>
{/if}

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px 6px 14px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .itemName {
        flex: 1;
        font-weight: 600;
    }
</style>
