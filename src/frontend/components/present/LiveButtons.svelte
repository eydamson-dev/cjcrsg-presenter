<script lang="ts">
    import { onDestroy } from "svelte"
    import { activePage, activeProject, activeScripture, activeShow, cachedShowsData, outLocked, outputCache, outputs, outputSlideCache, playingAudio, playingMetronome, presentationData, projects } from "../../stores"
    import { getLiveVerses } from "../bible/showVerses"
    import { getActiveOutputs, isOutCleared } from "../helpers/output"
    import { OutputHelper } from "../helpers/OutputHelper"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { clearAll, restoreOutput } from "../output/clear"
    import { canGoBack as canPowerPointStepBack, canGoNext as canPowerPointStep, openingPowerPoint } from "../show/ppt/playPowerPoint"

    export let inOneRow = false

    $: outputIds = getActiveOutputs($outputs, true, true, true)

    // on the Bible page they go through the verses, and not through the open song
    $: isBible = $activePage === "bible"
    $: liveVerses = getLiveVerses($outputs)
    $: hasSelectedVerses = !!$activeScripture.reference?.verses.some((a) => a.length)

    $: hasNextItem = ($activeShow?.index ?? -1) + 1 < ($projects[$activeProject || ""]?.shows?.length || 0)
    $: hasPreviousItem = ($activeShow?.index ?? 0) > 0

    $: powerPointIds = outputIds.filter((id) => $outputs[id]?.out?.slide?.type === "ppt")
    $: canPowerPointGoNext = [$presentationData] && !!powerPointIds.length && canPowerPointStep()
    $: canPowerPointGoBack = [$presentationData] && !!powerPointIds.length && canPowerPointStepBack()
    $: canPowerPointStart = $activeShow?.type === "ppt" && !powerPointIds.some((id) => $outputs[id].out?.slide?.id === $activeShow?.id)
    // until it is on the screen, a press does nothing
    $: isPowerPointOpening = !!$openingPowerPoint && $openingPowerPoint.id === $activeShow?.id

    $: canGoNext = isBible ? !!liveVerses || hasSelectedVerses : [outputIds, $activeShow, $cachedShowsData, $outputSlideCache] && !isPowerPointOpening && (hasNextItem || canPowerPointGoNext || canPowerPointStart || outputIds.some((id) => OutputHelper.getUpcoming(id)))
    // without any slide on screen, "Back" would show the last one
    $: canGoBack = isBible ? !!liveVerses : !isPowerPointOpening && outputIds.some((id) => ($outputs[id]?.out?.slide?.type === "ppt" ? canPowerPointGoBack || hasPreviousItem : $outputs[id]?.out?.slide) || (!!$activeShow && $outputSlideCache[id]?.id === $activeShow.id))

    $: isCleared = isOutCleared(null, $outputs) && !Object.values($playingAudio).some((a) => !a.isMic) && !$playingMetronome
    $: if (!isCleared) outputCache.set(null)

    // wait a moment, so a double click on "Clear" doesn't show it again
    let enableRestore = false
    let restoreTimeout: NodeJS.Timeout | null = null
    $: if (isCleared) startRestoreTimeout()
    function startRestoreTimeout() {
        enableRestore = false
        if (restoreTimeout) clearTimeout(restoreTimeout)
        restoreTimeout = setTimeout(() => (enableRestore = true), 1000)
    }
    onDestroy(() => restoreTimeout && clearTimeout(restoreTimeout))
</script>

<div class="buttons" class:inOneRow>
    <MaterialButton variant="contained" style="flex: 1;min-height: {inOneRow ? 46 : 56}px;font-size: 1.15em;font-weight: bold;" title="preview._next_slide [Arrow Right]" disabled={$outLocked || !canGoNext} on:click={() => OutputHelper.advanceOutputs("next")}>
        <span><T id="media.next" /> ›</span>
    </MaterialButton>

    <div class="row">
        <MaterialButton variant="outlined" style="flex: 1;min-width: max-content;padding: 8px 4px;" title="preview._previous_slide [Arrow Left]" disabled={$outLocked || !canGoBack} on:click={() => OutputHelper.advanceOutputs("previous")}>
            <span>‹ <T id="present.back" /></span>
        </MaterialButton>

        {#if isCleared && $outputCache}
            <MaterialButton variant="outlined" style="flex: 1;min-width: max-content;padding: 8px;" title="preview.restore_output" disabled={$outLocked || !enableRestore} on:click={restoreOutput}>
                <T id="present.show_again" />
            </MaterialButton>
        {:else}
            <MaterialButton variant="outlined" class="clearAll" style="flex: 1;padding: 8px;color: white;border-color: transparent;background: {$outLocked || isCleared ? 'var(--primary-darkest)' : 'var(--live-dark)'};" title="clear.all [esc]" disabled={$outLocked || isCleared} on:click={() => clearAll(true)}>
                <T id="clear.general" />
            </MaterialButton>
        {/if}
    </div>
</div>

<style>
    .buttons {
        flex: 1;
        min-width: 0;

        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    /* Back, Next, Clear */
    .inOneRow {
        display: grid;
        grid-template-columns: 1fr 1.7fr 1fr;
    }
    .inOneRow .row {
        display: contents;
    }
    .inOneRow .row > :global(:first-child) {
        order: -1;
    }
</style>
