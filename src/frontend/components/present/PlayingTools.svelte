<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { getMedia, getVideoDuration } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import { litValue, SOUNDS, SPEEDS, type Playing } from "./playingTools"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import StartEndBar from "./StartEndBar.svelte"
    import ToolRow from "./ToolRow.svelte"

    // the row "Playing" of a video

    export let values: Playing
    /** the video, for how long it is */
    export let path: string
    export let isPlaying = false
    export let canReset = false
    export let canPlay = true
    export let disabled = false

    const dispatch = createEventDispatcher<{ input: Partial<Playing>; change: Partial<Playing>; reset: void; play: void }>()

    let duration = 0
    $: loadDuration(path)
    async function loadDuration(file: string) {
        duration = 0
        if (!file) return
        // it might have been moved, or be on the internet
        const length = await getVideoDuration((await getMedia(file))?.path || file)
        // another video might be chosen by now
        if (file === path) duration = Number.isFinite(length) ? length : 0
    }

    $: sounds = SOUNDS.map(({ value, label }) => ({ value, text: translateText(label, $dictionary) }))
    $: speeds = SPEEDS.map(({ value, label }) => ({ value, text: translateText(label, $dictionary) }))
    $: litSound = litValue(SOUNDS, values.volume)
    $: litSpeed = litValue(SPEEDS, values.speed)
</script>

<ToolRow name="present.playing">
    <button type="button" class="toggle play" disabled={disabled || !canPlay} on:click={() => dispatch("play")}>
        <Icon id={isPlaying ? "stop" : "play"} size={0.9} white />
        <T id={isPlaying ? "media.stop" : "media.play"} />
    </button>
    <button type="button" class="toggle" class:active={values.loop} aria-pressed={values.loop} {disabled} on:click={() => dispatch("change", { loop: !values.loop })}><T id="present.repeat" /></button>

    <div class="choice">
        <SegmentedButtons label="present.sound" options={sounds} active={litSound} {disabled} on:select={(e) => dispatch("change", { volume: Number(e.detail) })} />
        <!-- a value that has no button -->
        {#if !litSound.length}<b class="other">{Math.round(values.volume * 100)}</b>{/if}
    </div>
    <div class="choice">
        <SegmentedButtons label="media.speed" options={speeds} active={litSpeed} {disabled} on:select={(e) => dispatch("change", { speed: Number(e.detail) })} />
        {#if !litSpeed.length}<b class="other">{values.speed}</b>{/if}
    </div>

    <StartEndBar {duration} fromTime={values.fromTime} toTime={values.toTime} {disabled} on:input={(e) => dispatch("input", e.detail)} on:change={(e) => dispatch("change", e.detail)} />

    <button type="button" class="reset" disabled={disabled || !canReset} on:click={() => dispatch("reset")}><T id="actions.reset" /></button>
</ToolRow>

<style>
    .toggle {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 32px;
        padding: 0 11px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    /* as wide with "Stop" as with "Play" */
    .play {
        min-width: 78px;
    }
    .toggle:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    .toggle.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    .toggle :global(svg) {
        fill: currentColor;
    }

    .choice {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .choice :global(.control) {
        flex-direction: row;
        align-items: center;
        gap: 8px;
    }
    .choice :global(.control .label) {
        display: block;
    }
    .other {
        font-size: 0.8em;
    }

    .reset {
        font: inherit;
        font-size: 0.85em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .reset:hover:not(:disabled) {
        text-decoration: underline;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
