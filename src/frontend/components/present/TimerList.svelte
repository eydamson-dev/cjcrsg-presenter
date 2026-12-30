<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Timer } from "../../../types/Show"
    import { dictionary, timers } from "../../stores"
    import { translateText } from "../../utils/language"
    import { keysToID, sortByName } from "../helpers/array"
    import { joinTimeBig } from "../helpers/time"
    import T from "../helpers/T.svelte"
    import { formatTime, getKind, getStart } from "./timerTools"
    import { toolWindow } from "./ToolColor.svelte"

    // all timers, to choose the one of this slide

    export let anchor: HTMLElement
    export let selected: string

    const dispatch = createEventDispatcher<{ pick: string; add: void; close: void }>()

    $: list = sortByName(keysToID($timers), "name", true)

    function getTime(timer: Timer, _updater: any) {
        const kind = getKind(timer)
        if (kind === "minutes") {
            const seconds = getStart(timer)
            if (seconds % 60) return formatTime(seconds)
            return translateText(seconds === 60 ? "present.timer_one_minute" : "present.timer_minutes", $dictionary, [String(seconds / 60)])
        }
        if (kind === "time") return translateText("present.timer_until", $dictionary, [(timer.time || "12:00").replace(/^0/, "")])
        if (kind === "event") return translateText("timer.to_event", $dictionary)
        if (kind === "pco") return "PCO Live"
        return translateText(kind === "up" ? "present.timer_counts_up" : "present.timer_variable", $dictionary)
    }
</script>

<div class="floatWindow editTools" use:toolWindow={{ anchor, close: () => dispatch("close") }}>
    {#each list as timer (timer.id)}
        {@const name = timer.name || joinTimeBig(getStart(timer))}
        <button type="button" class="timer" class:active={timer.id === selected} on:click={() => dispatch("pick", timer.id)}>
            <span class="name" data-title={name}>{name}</span>
            <span class="time">{getTime(timer, $dictionary)}</span>
        </button>
    {/each}
    <button type="button" class="add" on:click={() => dispatch("add")}><T id="present.timer_add" /></button>
</div>

<style>
    .floatWindow {
        position: fixed;
        z-index: 20;
        display: flex;
        flex-direction: column;
        width: 240px;
        overflow: hidden auto;
        padding: 6px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    button {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 10px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    button:hover:not(.active) {
        background-color: var(--hover);
    }
    .timer.active {
        color: var(--secondary-text);
        background-color: var(--secondary);
    }
    .name {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-weight: 600;
    }
    .time {
        flex-shrink: 0;
        opacity: 0.8;
    }
    .add {
        justify-content: flex-start;
        color: var(--secondary);
    }
</style>
