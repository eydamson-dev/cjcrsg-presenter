<script lang="ts">
    import { activeProject, activeShow, dictionary, outLocked, outputs, playerVideos, playingAudio, playingMetronome, projects, shows } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import { getBackgroundName } from "../helpers/backgroundName"
    import { getActiveOutputs, isOutCleared } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { translateText } from "../../utils/language"
    import { openProjectItem } from "../show/project"
    import { hasColumns, switchLayout } from "./presentLayout"

    export let showMore: boolean
    export let canSwitchLayout = false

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

<div class="bar" class:isCleared>
    <!-- first, so the title and the name flow around the buttons, and a long name gets a full line below them -->
    <div class="right">
        {#if $outLocked}
            <MaterialButton style="padding: 2px 8px;" title="preview._unlock [Ctrl+L]" on:click={() => outLocked.set(false)} white>
                <Icon id="locked" size={0.9} white />
                <T id="present.locked" />
            </MaterialButton>
        {/if}

        {#if canSwitchLayout}
            <button id="switchLayout" class="switchLayout" class:columns={$hasColumns} role="switch" aria-checked={$hasColumns} aria-label={translateText("present.switch_layout", $dictionary)} data-title={translateText("present.switch_layout", $dictionary)} on:click={switchLayout}>
                <span class="knob"></span>
                <span class="side below"><Icon id="layoutBelow" white /></span>
                <span class="side beside"><Icon id="layoutBeside" white /></span>
            </button>
        {/if}

        <MaterialButton style="padding: 2px 8px;" icon="more" title={showMore ? "actions.close" : "present.more_controls"} on:click={() => (showMore = !showMore)} white />
    </div>

    <span class="title"><T id={isCleared ? "present.nothing_on_screen" : "present.on_screen_now"} /></span>

    {#if !isCleared && otherShowId}
        <button class="other" on:click={openOther}
            ><p class="name">{otherName}</p>
            <Icon id="arrow_right" size={0.9} white /></button
        >
    {:else if !isCleared && otherName}
        <span class="other"><p class="name">{otherName}</p></span>
    {/if}
</div>

<style>
    .bar {
        display: flow-root;

        padding-block: 8px;
        padding-inline-start: 12px;
        flex-shrink: 0;
        line-height: 20px;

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
        display: inline-block;
        vertical-align: top;
        margin-inline-end: 6px;

        font-weight: bold;
        white-space: nowrap;
    }

    .other {
        display: inline-flex;
        vertical-align: top;
        align-items: center;
        gap: 2px;
        max-width: 100%;
        height: 20px;
        padding-inline-end: 6px;

        font: inherit;
        font-size: 0.9em;
        color: inherit;
        background: none;
        border: none;
    }
    .name {
        min-width: 0;
    }
    button.other {
        cursor: pointer;
    }
    button.other .name {
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    /* as high as one line, so the second line is free */
    .right {
        float: inline-end;
        display: flex;
        align-items: center;
        height: 20px;
        margin-inline-start: 4px;
    }

    .switchLayout {
        position: relative;
        display: flex;
        flex-shrink: 0;
        width: 62px;
        height: 26px;

        /* darkens the color of the bar, red or not */
        background-color: rgb(0 0 0 / 0.45);
        border: 1px solid rgb(255 255 255 / 0.55);
        border-radius: 13px;
        cursor: pointer;
    }
    .knob {
        position: absolute;
        top: 1px;
        inset-inline-start: 1px;
        width: 30px;
        height: 22px;

        background-color: white;
        border-radius: 11px;
        transition: inset-inline-start 0.15s;
    }
    .columns .knob {
        inset-inline-start: 29px;
    }
    .side {
        position: relative;
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        color: rgb(255 255 255 / 0.6);
    }
    .switchLayout:not(.columns) .below,
    .switchLayout.columns .beside {
        color: #161c33;
    }
</style>
