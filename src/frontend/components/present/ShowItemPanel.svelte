<script lang="ts">
    import { activeProject, activeShow, editingProjectTemplate, outLocked, outputs, projects, projectTemplates } from "../../stores"
    import { findMatchingOut } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { showItem } from "./showItem"

    // the item in the service also has its name, and how a video is played
    $: serviceItem = ($editingProjectTemplate ? $projectTemplates[$editingProjectTemplate] : $projects[$activeProject || ""])?.shows?.[$activeShow?.index ?? -1]
    $: item = serviceItem?.id === $activeShow?.id ? { ...$activeShow, ...serviceItem } : $activeShow

    $: isOnScreen = !!item && findMatchingOut(item.id, $outputs) !== null
</script>

{#if item}
    <div class="show">
        {#if isOnScreen}
            <p class="onScreen"><T id="present.on_screen" /></p>
        {:else}
            <MaterialButton id="showItem" variant="contained" icon="play" style="width: 100%;min-height: 56px;justify-content: center;font-size: 1.15em;font-weight: bold;" disabled={$outLocked} on:click={() => item && showItem(item)}>
                <T id="present.show_on_screen" />
            </MaterialButton>
        {/if}
    </div>
{/if}

<style>
    .show {
        flex: 1;
        padding: 10px;
    }

    .onScreen {
        --live: #d92f3f;

        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 56px;

        font-size: 1.15em;
        font-weight: bold;
        color: white;
        background-color: var(--live);
        border-radius: 4px;
    }
</style>
