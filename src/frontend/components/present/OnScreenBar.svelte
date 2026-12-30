<script lang="ts">
    import { activeProject, activeShow, outLocked, outputs, playerVideos, playingAudio, playingMetronome, projects, shows } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import { getBackgroundName } from "../helpers/backgroundName"
    import { getActiveOutputs, isOutCleared } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { openProjectItem } from "../show/project"
    import { switchLayout } from "./presentLayout"

    export let showMore: boolean
    export let canSwitchLayout = false

    // only the icon when there is no room for the word
    let width = 0

    $: outputId = getActiveOutputs($outputs, true, true, true)[0]
    $: out = $outputs[outputId]?.out
    $: isCleared = isOutCleared(null, $outputs) && !Object.keys($playingAudio).length && !$playingMetronome

    // another item can be on screen while this one is edited
    $: outShowId = out?.slide?.id && $shows[out.slide.id] ? out.slide.id : ""
    $: otherShowId = outShowId && outShowId !== $activeShow?.id ? outShowId : ""
    // a slide is never called what its background is called
    $: otherName = otherShowId ? $shows[otherShowId].name : out?.slide ? (out.slide.id !== $activeShow?.id ? out.slide.name || "" : "") : getBackgroundName(out?.background, $playerVideos)

    function openOther() {
        if (!otherShowId) return

        const items = $projects[$activeProject || ""]?.shows || []
        const outIndex = out?.slide?.projectIndex ?? -1
        const index = items[outIndex]?.id === otherShowId ? outIndex : items.findIndex((item) => item.id === otherShowId)
        if (index < 0) activeShow.set({ id: otherShowId, type: "show" })
        else openProjectItem($activeProject || "", index)
    }
</script>

<div class="bar" class:isCleared bind:clientWidth={width}>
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

        {#if canSwitchLayout}
            <MaterialButton id="switchLayout" class="switchLayout" style="padding: 3px 8px;gap: 5px;font-size: 0.85em;" title="present.switch_layout" on:click={switchLayout} white>
                <Icon id="layout" size={0.9} white />
                {#if width > 265}<T id="present.layout" />{/if}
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

    .bar :global(button.switchLayout) {
        border: 1px solid rgb(255 255 255 / 0.4) !important;
    }
    .bar.isCleared :global(button.switchLayout) {
        border-color: var(--primary-lighter) !important;
    }

    .title {
        font-weight: bold;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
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
