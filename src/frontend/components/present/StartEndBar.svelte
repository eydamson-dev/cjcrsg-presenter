<script lang="ts">
    import { createEventDispatcher, onDestroy } from "svelte"
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getEnds, moveEnd, storedEnds, timeText, type Ends } from "./playingTools"

    // one bar with a handle for where a video starts and one for where it ends

    /** 0 while it is not known */
    export let duration = 0
    export let fromTime = 0
    export let toTime = 0
    export let disabled = false

    // "input" while dragging, "change" when it is let go
    type Times = { fromTime: number; toTime: number }
    const dispatch = createEventDispatcher<{ input: Times; change: Times }>()

    $: known = duration > 1
    $: ends = known ? getEnds(fromTime, toTime, duration) : { from: 0, to: 0 }
    $: left = known ? (ends.from / duration) * 100 : 0
    $: right = known ? (ends.to / duration) * 100 : 100
    $: text = known ? translateText("present.time_range", $dictionary, [timeText(ends.from), timeText(ends.to)]) : ""

    let bar: HTMLElement | undefined
    let dragged: { which: "from" | "to"; ends: Ends } | null = null

    function getSeconds(e: PointerEvent) {
        const box = bar!.getBoundingClientRect()
        return Math.max(0, Math.min(1, (e.clientX - box.left) / Math.max(1, box.width))) * duration
    }

    // the nearest handle goes to where it is pressed
    function press(e: PointerEvent) {
        if (disabled || !known || e.button !== 0) return
        e.preventDefault()

        const seconds = getSeconds(e)
        const which = Math.abs(seconds - ends.from) <= Math.abs(seconds - ends.to) ? "from" : "to"
        dragged = { which, ends }
        move(e)

        window.addEventListener("pointermove", move)
        window.addEventListener("pointerup", release)
    }
    function move(e: PointerEvent) {
        if (!dragged) return
        const next = moveEnd(dragged.ends, dragged.which, getSeconds(e), duration)
        if (next.from === dragged.ends.from && next.to === dragged.ends.to) return
        dragged.ends = next
        dispatch("input", storedEnds(next, duration))
    }
    function release() {
        stopListening()
        if (dragged) dispatch("change", storedEnds(dragged.ends, duration))
        dragged = null
    }
    function stopListening() {
        window.removeEventListener("pointermove", move)
        window.removeEventListener("pointerup", release)
    }
    onDestroy(stopListening)

    // the arrow keys move the handle, and not the slide on the screen
    function keydown(e: KeyboardEvent, which: "from" | "to") {
        if (!e.key.startsWith("Arrow")) return
        e.preventDefault()
        e.stopPropagation()
        if (disabled || !known) return

        const by = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1
        const next = moveEnd(ends, which, ends[which] + by, duration)
        if (next[which] !== ends[which]) dispatch("change", storedEnds(next, duration))
    }
</script>

<div class="startEnd" class:disabled={disabled || !known} bind:this={bar} on:pointerdown={press} role="group" aria-label={translateText("present.start_end", $dictionary)}>
    <div class="range" style="left: {left}%;right: {100 - right}%;" />
    <span class="text">{translateText("present.start_end", $dictionary)} <b>{text}</b></span>

    {#if known}
        <div class="handle" style="left: {left}%;transform: translateX(-{left}%);" role="slider" tabindex="0" aria-label={translateText("inputs.start", $dictionary)} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={ends.from} aria-valuetext={timeText(ends.from)} on:keydown={(e) => keydown(e, "from")} />
        <div class="handle" style="left: {right}%;transform: translateX(-{right}%);" role="slider" tabindex="0" aria-label={translateText("inputs.end", $dictionary)} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={ends.to} aria-valuetext={timeText(ends.to)} on:keydown={(e) => keydown(e, "to")} />
    {/if}
</div>

<style>
    .startEnd {
        position: relative;
        flex: 0 1 232px;
        min-width: 200px;
        height: 32px;
        overflow: hidden;

        display: flex;
        align-items: center;
        justify-content: center;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
        touch-action: none;
        user-select: none;
    }
    .startEnd.disabled {
        opacity: 0.5;
        cursor: default;
    }

    .range {
        position: absolute;
        inset-block: 0;
        background-color: var(--secondary);
        opacity: 0.3;
    }
    .text {
        position: relative;
        white-space: nowrap;
        font-size: 0.8em;
        pointer-events: none;
    }
    .handle {
        position: absolute;
        inset-block: 0;
        width: 12px;
        background-color: var(--secondary);
        border-radius: 4px;
        cursor: ew-resize;
    }
    .handle:focus-visible {
        outline: 2px solid var(--text);
        outline-offset: -2px;
    }
</style>
