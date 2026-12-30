<script lang="ts">
    import { clearAudio } from "../../audio/audioFading"
    import { dictionary, effects, outLocked, outputs, overlays, overlayTimers, playerVideos, playingAudio, playingMetronome, scenes } from "../../stores"
    import { translateText } from "../../utils/language"
    import { stopMetronome } from "../drawer/audio/metronome"
    import { clearBackground, clearOverlay, clearScene, clearSlide, clearTimers } from "../output/clear"
    import Icon from "../helpers/Icon.svelte"
    import { getBackgroundName } from "../helpers/backgroundName"
    import { getFileName, removeExtension } from "../helpers/media"
    import { getActiveOutputs, isOutCleared } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { getOnScreenItems, type OnScreenItem } from "./onScreenItems"

    // Everything on the screen by name, so one thing can be taken off without clearing the rest.

    $: outputIds = getActiveOutputs($outputs, true, true, true)
    $: items = getOnScreenItems(
        outputIds.map((id) => $outputs[id]?.out),
        {
            hasSlide: !isOutCleared("slide", $outputs),
            hasTimer: outputIds.some((id) => $outputs[id]?.out?.transition) || Object.values($overlayTimers).some((a) => outputIds.includes(a.outputId)),
            overlays: $overlays,
            effects: $effects,
            scenes: $scenes,
            audio: $playingAudio,
            hasMetronome: !!$playingMetronome,
            getFileLabel: (path) => $playerVideos[path]?.name || removeExtension(getFileName(path)),
            getBackgroundName: (background) => getBackgroundName(background, $playerVideos)
        }
    )

    function takeOff({ type, id }: OnScreenItem) {
        if ($outLocked) return

        if (type === "background") clearBackground()
        else if (type === "slide") clearSlide()
        else if (type === "overlay" || type === "effect") clearOverlay(id)
        else if (type === "scene") clearScene()
        else if (type === "timer") clearTimers()
        else if (type === "metronome") stopMetronome()
        else clearAudio(id, { clearPlaylist: true, clearMicrophones: true })
    }
</script>

{#if items.length}
    <div class="items">
        {#each items as item (item.type + item.id)}
            <button type="button" class="onScreenItem" disabled={$outLocked} data-title={translateText("present.take_off", $dictionary)} on:click={() => takeOff(item)}>
                <Icon id={item.icon} size={0.9} white />
                <span class="itemLabel"
                    >{#if item.name}{item.name}{:else}<T id={item.label} />{/if}</span
                >
                <Icon id="close" size={0.9} white />
            </button>
        {/each}
    </div>
{/if}

<style>
    .items {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;

        padding: 0 10px 10px;
    }

    .onScreenItem {
        display: flex;
        align-items: center;
        gap: 7px;

        max-width: 100%;
        height: 30px;
        padding: 0 9px;

        font: inherit;
        font-size: 0.85em;
        color: white;
        background-color: var(--live-dark);
        border: 1px solid transparent;
        border-radius: 15px;
        cursor: pointer;
    }
    .onScreenItem:hover:not(:disabled) {
        background-color: var(--live);
    }
    .onScreenItem:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .itemLabel {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
