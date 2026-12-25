<script lang="ts">
    import type { OutData } from "../../../types/Output"
    import { activeProject, activeShow, editingProjectTemplate, outLocked, outputs, projects, projectTemplates } from "../../stores"
    import { getMedia } from "../helpers/media"
    import { getActiveOutputs } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { showItem } from "./showItem"

    // the item in the service also has its name, and how a video is played
    $: serviceItem = ($editingProjectTemplate ? $projectTemplates[$editingProjectTemplate] : $projects[$activeProject || ""])?.shows?.[$activeShow?.index ?? -1]
    $: item = serviceItem?.id === $activeShow?.id ? { ...$activeShow, ...serviceItem } : $activeShow

    // the file can be somewhere else than where it was added from
    let path = ""
    $: findPath(item?.type === "image" || item?.type === "video" ? item.id : "")
    async function findPath(id: string) {
        path = ""
        const located = id ? await getMedia(id) : null
        if (item?.id === id) path = located?.path || ""
    }

    // the same screens as the button and the names above
    $: outs = getActiveOutputs($outputs, true, true, true).map((id) => $outputs[id]?.out)
    $: isOnScreen = !!item && outs.length > 0 && outs.every((out) => !!out && isShown(out, item?.id || "", path))
    function isShown(out: OutData, id: string, filePath: string) {
        const background = out.background?.path || out.background?.id || ""
        return (!!background && [id, filePath].includes(background)) || !!out.overlays?.includes(id) || !!out.effects?.includes(id)
    }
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
