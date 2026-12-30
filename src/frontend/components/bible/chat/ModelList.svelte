<script lang="ts">
    import { createEventDispatcher, tick } from "svelte"
    import type { AIProviderId, ModelOption } from "../../../../types/ai/Ai"
    import { activePopup, ai, contextActive, dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { isTypingTarget } from "../../../utils/shortcutsHelper"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Loader from "../../main/Loader.svelte"
    import { getBolts, getTime, groupModels } from "./aiModels"
    import { MODEL_TIMES } from "./modelTimes"

    export let providerId: AIProviderId
    export let models: ModelOption[] = []
    /** The one with the check mark, it can be missing in the list. */
    export let chosen: ModelOption
    export let loading = false
    export let failed = false
    export let thinkLonger = false
    /** It floats over the chat, takes the keys and has "AI settings". */
    export let popover = false
    export let maxHeight = 0

    const dispatch = createEventDispatcher<{ choose: ModelOption; level: boolean; retry: null; settings: null; close: null }>()

    $: groups = groupModels(models, providerId)
    // an AI that says nothing about its models has one list
    $: hasHeads = !!(groups.suggested.length || groups.free.length)
    $: current = models.find((a) => a.id === chosen.id) || chosen
    $: canThink = !!current.effort?.long

    let showAll = false
    // the chosen one should be seen
    $: if (hasHeads && groups.more.some((a) => a.id === chosen.id)) showAll = true
    $: hiddenCount = hasHeads && !showAll ? groups.more.length : 0

    $: sections = getSections(models, groups, chosen, showAll, loading)
    function getSections(list: ModelOption[], parts: typeof groups, picked: ModelOption, all: boolean, isLoading: boolean): { title?: string; note?: string; models: ModelOption[] }[] {
        if (!list.length) return isLoading ? [] : [{ models: [picked] }]

        const missing = list.some((a) => a.id === picked.id) || !picked.id ? [] : [picked]
        const heads = !!(parts.suggested.length || parts.free.length)
        const listed = heads
            ? [
                  { title: "bible.model_suggested", models: parts.suggested },
                  { title: "bible.model_free", note: "bible.model_free_tip", models: parts.free },
                  { title: "bible.model_more", models: all ? parts.more : [] }
              ]
            : [{ models: parts.more }]
        return [{ models: missing }, ...listed].filter((a) => a.models.length)
    }

    function getTimeText(seconds: number | undefined, ..._updaters: any[]) {
        if (!seconds) return translateText("bible.model_unmeasured")
        return seconds === 1 ? translateText("bible.model_one_second") : translateText("bible.model_seconds").replace("$1", String(seconds))
    }

    // KEYS

    let listElem: HTMLDivElement | undefined

    $: if (popover && !loading) focusChosen()
    async function focusChosen() {
        await tick()
        listElem?.querySelector<HTMLElement>(".row.on")?.focus()
    }

    async function showMore() {
        const first = groups.more[0]?.id
        showAll = true
        await tick()
        listElem?.querySelector<HTMLElement>(`[data-model="${CSS.escape(first || "")}"]`)?.focus()
    }

    // the keys that are used here go no further, so the screen never changes
    function keydown(e: KeyboardEvent) {
        if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
        if (popover && ($activePopup || $contextActive)) return

        const isArrow = e.key === "ArrowUp" || e.key === "ArrowDown"
        const isSideways = e.key === "ArrowLeft" || e.key === "ArrowRight"
        if (!isArrow && !isSideways && !["Enter", " ", "Tab", "Escape"].includes(e.key)) return
        // in a window it closes the window, as everywhere
        if (e.key === "Escape" && !popover) return

        e.stopPropagation()
        const focused = document.activeElement as HTMLElement | null
        const isInside = !!focused && !!listElem?.contains(focused)
        // a field took the cursor while the list is open: it is typed in as always
        if (e.key !== "Escape" && !isInside && isTypingTarget(focused)) return

        if (e.key === "Escape") {
            e.preventDefault()
            dispatch("close")
        } else if (isArrow) {
            e.preventDefault()
            move(e.key === "ArrowUp" ? -1 : 1)
        } else if (isSideways) {
            e.preventDefault()
            if (isInside && focused?.classList.contains("level")) move(e.key === "ArrowLeft" ? -1 : 1, ".level")
        } else if (e.key !== "Tab" && (e.repeat || !isInside)) e.preventDefault()
    }

    function move(step: number, selector = "button") {
        const buttons = Array.from(listElem?.querySelectorAll<HTMLButtonElement>(selector) || []).filter((a) => !a.disabled)
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
        if (index < 0) focusChosen()
        else buttons[Math.min(Math.max(index + step, 0), buttons.length - 1)].focus()
    }
</script>

<svelte:window on:keydown|capture={(e) => popover && keydown(e)} />

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="modelList" class:popover tabindex="-1" bind:this={listElem} style={maxHeight > 0 ? `max-height: ${maxHeight}px;` : ""} on:keydown={(e) => !popover && keydown(e)}>
    {#if providerId === "opencode" && models.length}
        <div class="top">
            <div class="levels" class:off={!canThink}>
                <button type="button" class="level" class:on={!thinkLonger} disabled={!canThink} on:click={() => dispatch("level", false)}>
                    <Icon id="bolt" white />
                    <T id="bible.model_fast" />
                </button>
                <button type="button" class="level" class:on={thinkLonger} disabled={!canThink} on:click={() => dispatch("level", true)}>
                    <Icon id="think" white />
                    <T id="bible.model_think" />
                </button>
            </div>
            <p class="hint"><T id={!canThink ? "bible.model_one_way" : thinkLonger ? "bible.model_think_tip" : "bible.model_fast_tip"} /></p>
        </div>
    {/if}

    <div class="rows">
        {#each sections as section}
            {#if section.title}
                <div class="heading">
                    <span><T id={section.title} /></span>
                    {#if section.note}<span class="headingNote"><T id={section.note} /></span>{/if}
                </div>
            {/if}

            {#each section.models as model (model.id)}
                {@const seconds = getTime(model, thinkLonger, providerId, $ai.llm?.times)}
                {@const bolts = getBolts(seconds)}
                {@const canThinkLonger = !!model.effort?.long || (providerId === "opencode" && !models.length && !!MODEL_TIMES[model.id]?.long)}
                <button type="button" class="row" class:on={model.id === chosen.id} data-model={model.id} aria-pressed={model.id === chosen.id} on:click={() => dispatch("choose", model)}>
                    <span class="mark">
                        {#if model.id === chosen.id}<Icon id="check" size={1.1} />{/if}
                    </span>
                    <span class="name">{model.name}</span>
                    <span class="mark" data-title={canThinkLonger ? translateText("bible.model_can_think", $dictionary) : ""}>
                        {#if canThinkLonger}<Icon id="think" size={1.1} color="#f48fd0" white />{/if}
                    </span>
                    <span class="bolts" data-title={getTimeText(seconds, $dictionary)}>
                        {#each [1, 2, 3] as bolt}
                            <Icon id="bolt" size={0.95} color={bolt <= bolts ? "#ffd166" : ""} style={bolt <= bolts ? "" : "opacity: 0.2;"} white />
                        {/each}
                    </span>
                    <span class="time">{seconds ? `${seconds} s` : "–"}</span>
                </button>
            {/each}
        {/each}

        {#if loading}
            <div class="status" role="status"><Loader size={0.6} /></div>
        {:else if failed}
            <div class="status">
                <p><T id="bible.model_no_list" /></p>
                <MaterialButton variant="outlined" style="padding: 5px 12px;" on:click={() => dispatch("retry")}>
                    <T id="bible.try_again" />
                </MaterialButton>
            </div>
        {/if}

        {#if hiddenCount}
            <button type="button" class="row link" on:click={showMore}>
                <span class="mark"><Icon id="arrow_down" size={1.2} /></span>
                {#if hiddenCount === 1}
                    <T id="bible.model_show_one" />
                {:else}
                    <T id="bible.model_show_more" replace={[String(hiddenCount)]} />
                {/if}
            </button>
        {/if}
    </div>

    <div class="foot">
        <span class="legend"><Icon id="bolt" color="#ffd166" white /><T id="bible.model_legend_fast" /></span>
        {#if providerId === "opencode"}
            <span class="legend"><Icon id="think" color="#f48fd0" white /><T id="bible.model_legend_think" /></span>
        {/if}
        {#if popover}
            <button type="button" class="settings" on:click={() => dispatch("settings")}>
                <Icon id="options" />
                <T id="bible.model_settings" />
            </button>
        {/if}
    </div>
</div>

<style>
    .modelList {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-height: clamp(220px, calc(100vh - 400px), 360px);
        overflow: hidden auto;
        outline: none;

        font-size: 0.95em;
        color: var(--text);
        text-align: start;
        background: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .modelList.popover {
        position: absolute;
        bottom: calc(100% + 6px);
        inset-inline-end: 0;
        z-index: 10;

        width: min(470px, 100%);
        box-shadow: 0 6px 16px rgb(0 0 0 / 0.5);
    }

    .top {
        flex-shrink: 0;
        padding: 12px 14px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .levels {
        display: flex;
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        overflow: hidden;
    }
    .levels.off {
        opacity: 0.4;
    }
    .level {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 36px;

        font: inherit;
        font-weight: 600;
        color: var(--text);
        background: var(--primary-darker);
        border: none;
        cursor: pointer;
    }
    .level.on {
        color: var(--secondary-text);
        background: var(--secondary);
    }
    .level:disabled {
        cursor: default;
    }
    .level:focus-visible,
    .settings:focus-visible {
        outline: 2px solid var(--text);
        outline-offset: -3px;
    }
    .hint {
        margin-top: 8px;

        font-size: 0.88em;
        line-height: 1.4;
        white-space: normal;
        opacity: 0.75;
    }

    .rows {
        flex: 1 1 auto;
        /* the rest of the list scrolls, when there is hardly any room */
        min-height: 76px;
        overflow: hidden auto;
        padding-bottom: 6px;
    }
    .heading {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 2px 12px;
        padding: 12px 14px 5px;

        font-size: 0.8em;
        font-weight: bold;
        opacity: 0.6;
    }
    .headingNote {
        font-weight: normal;
        white-space: normal;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 7px 14px;

        font: inherit;
        text-align: start;
        color: inherit;
        background: none;
        border: none;
        outline: none;
        cursor: pointer;
    }
    .row:hover,
    .row:focus,
    .row.on {
        background: var(--hover);
    }
    /* apart from the chosen one, while the arrows move */
    .row:focus-visible {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }
    .row.link {
        color: var(--secondary);
    }
    .name {
        flex: 1;
        min-width: 0;

        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .mark {
        display: flex;
        flex-shrink: 0;
        width: 18px;
    }
    .bolts {
        display: flex;
        flex-shrink: 0;
        width: 46px;
    }
    .time {
        flex-shrink: 0;
        width: 44px;

        font-size: 0.88em;
        text-align: end;
        white-space: nowrap;
        opacity: 0.75;
    }

    /* in a narrow chat the name has a line of its own */
    @container (max-width: 320px) {
        .row {
            flex-wrap: wrap;
            gap: 2px 10px;
        }
        .row:not(.link) .name {
            flex-basis: calc(100% - 28px);
            white-space: normal;
        }
        .row:not(.link) .name + .mark {
            margin-inline-start: 28px;
        }
    }

    .status {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
        padding: 10px 14px;
        white-space: normal;
    }

    .foot {
        display: flex;
        flex-wrap: wrap;
        flex-shrink: 0;
        gap: 4px 18px;
        padding: 9px 14px;

        font-size: 0.85em;
        border-top: 1px solid var(--primary-lighter);
    }
    .legend,
    .settings {
        display: flex;
        align-items: center;
        gap: 5px;
    }
    .legend {
        opacity: 0.85;
    }
    .settings {
        margin-inline-start: auto;
        padding: 0;

        font: inherit;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
</style>
