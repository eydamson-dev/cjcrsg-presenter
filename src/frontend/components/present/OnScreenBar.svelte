<script lang="ts">
    import { activeProject, activeShow, outLocked, outputs, playingAudio, playingMetronome, projects, shows } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import { getFileName, removeExtension } from "../helpers/media"
    import { getActiveOutputs, isOutCleared } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { openProjectItem } from "../show/project"

    export let showMore: boolean

    $: outputId = getActiveOutputs($outputs, true, true, true)[0]
    $: out = $outputs[outputId]?.out
    $: isCleared = isOutCleared(null, $outputs) && !Object.keys($playingAudio).length && !$playingMetronome

    // another item can be on screen while this one is edited
    $: outShowId = out?.slide?.id && $shows[out.slide.id] ? out.slide.id : ""
    $: otherShowId = outShowId && outShowId !== $activeShow?.id ? outShowId : ""
    $: otherName = otherShowId ? $shows[otherShowId].name : out?.slide?.id !== $activeShow?.id ? out?.slide?.name || getFileLabel(out?.background?.path) : ""

    const getFileLabel = (path = "") => removeExtension(getFileName(path))

    function openOther() {
        if (!otherShowId) return

        const items = $projects[$activeProject || ""]?.shows || []
        const outIndex = out?.slide?.projectIndex ?? -1
        const index = items[outIndex]?.id === otherShowId ? outIndex : items.findIndex((item) => item.id === otherShowId)
        if (index < 0) activeShow.set({ id: otherShowId, type: "show" })
        else openProjectItem($activeProject || "", index)
    }
</script>

<div class="bar" class:isCleared>
    <span class="title"><T id={isCleared ? "present.nothing_on_screen" : "present.on_screen_now"} /></span>

    {#if !isCleared && otherShowId}
        <button class="other" on:click={openOther}
            ><p>{otherName}</p>
            <Icon id="arrow_right" size={0.9} white /></button
        >
    {:else if !isCleared && otherName}
        <span class="other"><p>{otherName}</p></span>
    {/if}

    <div class="right">
        {#if $outLocked}
            <MaterialButton style="padding: 4px 8px;" title="preview._unlock [Ctrl+L]" on:click={() => outLocked.set(false)} white>
                <Icon id="locked" size={0.9} white />
                <T id="present.locked" />
            </MaterialButton>
        {/if}

        <MaterialButton style="padding: 4px 8px;" icon="more" title={showMore ? "actions.close" : "present.more_controls"} on:click={() => (showMore = !showMore)} white />
    </div>
</div>

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 10px;

        height: 36px;
        padding-inline-start: 12px;
        flex-shrink: 0;

        color: white;
        background-color: var(--live);
    }
    .bar.isCleared {
        color: var(--text);
        background-color: var(--primary-darkest);
    }
    .bar :global(button) {
        color: inherit !important;
    }

    .title {
        font-weight: bold;
        white-space: nowrap;
    }

    .other {
        display: flex;
        align-items: center;
        gap: 2px;
        min-width: 0;

        font: inherit;
        font-size: 0.9em;
        color: inherit;
        background: none;
        border: none;
    }
    button.other {
        cursor: pointer;
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .right {
        display: flex;
        align-items: center;
        margin-inline-start: auto;
        flex-shrink: 0;
    }
</style>
