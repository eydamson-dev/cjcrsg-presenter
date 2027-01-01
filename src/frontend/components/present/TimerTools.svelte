<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import type { DropdownOptions } from "../../../types/Input"
    import type { CustomFont, Item, Timer } from "../../../types/Show"
    import { activeEdit, activePopup, activeTimers, customFonts, dictionary, events, selected, timers } from "../../stores"
    import { translateText } from "../../utils/language"
    import { addSlideAction, slideHasAction } from "../actions/actions"
    import { getDateString } from "../drawer/calendar/calendar"
    import { createNewTimer, getCurrentTimerValue } from "../drawer/timers/timers"
    import { addStyleString } from "../edit/scripts/textStyle"
    import { getSystemFontsList, getFontName, mergeCustomFonts } from "../helpers/fonts"
    import Icon from "../helpers/Icon.svelte"
    import { getLayoutRef } from "../helpers/show"
    import { getStyles } from "../helpers/style"
    import { joinTimeBig } from "../helpers/time"
    import T from "../helpers/T.svelte"
    import { readColor, writeColor } from "./commonTools"
    import { editTimer } from "./heldEdits"
    import { changeSlideItems } from "./itemActions"
    import { getTargetKey, type ItemTarget } from "./itemTarget"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import TimerList from "./TimerList.svelte"
    import { changeKind, formatTime, getKind, getLook, getStart, QUICK_MINUTES, readShadow, setLook, setSeconds, typedTime, WARN_TIMES, writeShadow, type Look, type Shadow } from "./timerTools"
    import { startTry, stopTry, timerTry } from "./timerTry"
    import ToolColor from "./ToolColor.svelte"
    import ToolRow from "./ToolRow.svelte"
    import ToolSlider from "./ToolSlider.svelte"

    // The tools of a timer. A change of the timer is for all slides with it, a change of its look is for this slide.

    export let target: ItemTarget
    export let indexes: number[]
    /** the items at "indexes" */
    export let items: Item[]
    /** the one that the values are shown from */
    export let item: Item
    export let showFonts: CustomFont[] = []
    export let disabled = false

    const getId = (a: Item) => a.timer?.id || a.timerId || ""
    $: id = getId(item)
    $: timer = $timers[id] as Timer | undefined
    $: kind = timer ? getKind(timer) : null
    // nothing of these is overwritten here
    $: isFixed = kind === "pco" || kind === "up" || kind === "variable"
    $: name = timer ? timer.name || joinTimeBig(getStart(timer)) : "—"
    const KIND_WORDS: { [key: string]: string } = { pco: "PCO Live", up: "present.timer_counts_up", variable: "present.timer_variable" }

    // CHANGE

    function change(edit: (timer: Timer) => Timer) {
        if (disabled) return
        new Set(items.map(getId)).forEach((timerId) => $timers[timerId] && editTimer(timerId, edit))
    }
    const setTimer = (values: Partial<Timer>) => change((old) => ({ ...old, ...values }))

    // one drag of a slider is one step to undo
    let dragId = 0
    function changeItems(edit: (item: Item) => Item, isDrag = false) {
        if (disabled) return
        // a press after a drag is its own step
        dragId = isDrag ? dragId || Date.now() : 0
        changeSlideItems(target, indexes, edit, isDrag ? `item_values_${getTargetKey(target)}_${dragId}` : "")
    }
    const setStyle = (key: string, value: string | null, isDrag = false) => changeItems((old) => ({ ...old, style: addStyleString(old.style || "", [key, value]) }), isDrag)
    const setView = (values: { padding?: boolean; showHours?: boolean }) => changeItems((old) => ({ ...old, timer: { ...old.timer!, ...values } }))

    // WHICH TIMER

    let changeButton: HTMLButtonElement | undefined
    let listOpened = false
    $: if (disabled || isFixed) listOpened = false

    function useTimer(timerId: string) {
        listOpened = false
        const next = $timers[timerId]
        if (disabled || !next) return

        changeItems((old) => {
            const { viewType, circleMask, showHours, padding } = old.timer || ({} as NonNullable<Item["timer"]>)
            const kept = { ...old, timer: { ...next, id: timerId, viewType, circleMask, showHours, padding } as Item["timer"] }
            delete kept.timerId
            return kept
        })
        if (next.type === "counter") startWithSlide()
    }

    /** As a new timer on a slide, it starts when the slide is shown. */
    function startWithSlide() {
        // a template or overlay is not shown as a slide of a service
        if (target.type !== "show") return
        const index = $activeEdit.slide ?? -1
        if (!slideHasAction(getLayoutRef(target.showId)[index]?.data?.actions, "start_slide_timers")) addSlideAction(index, "start_slide_timers")
    }

    function newTimer() {
        if (disabled) return
        const timerId = createNewTimer()
        editTimer(timerId, (old) => ({ ...old, start: 300, end: 0 }))
        useTimer(timerId)
    }

    function openTimer() {
        selected.set({ id: "timer", data: [{ id }] })
        activePopup.set("timer")
    }

    // TIME

    $: eventList = Object.entries($events)
        .filter(([eventId, event]: any) => eventId === timer?.event || new Date(event.from).getTime() > Date.now())
        .sort(([, a]: any, [, b]: any) => new Date(a.from).getTime() - new Date(b.from).getTime())
        .map(([value, event]: any) => ({ value, label: `${getDateString(new Date(event.from))}: ${event.name}` }))

    $: kinds = [
        { value: "minutes", text: translateText("timer.minutes", $dictionary) },
        { value: "time", text: translateText("present.timer_to_time", $dictionary) },
        { value: "event", text: translateText("present.timer_to_event", $dictionary) }
    ]
    function pickKind(value: string | number) {
        if (value === kind) return
        change((old) => changeKind(old, value as "minutes" | "time" | "event", String(eventList[0]?.value || "")))
        if (value === "minutes") startWithSlide()
    }

    $: seconds = timer ? getStart(timer) : 0
    const setMinutes = (value: number) => change((old) => setSeconds(old, value))
    // not through "change", as another item can be selected by now
    const typing = typedTime((ids, value) => ids.forEach((timerId) => $timers[timerId] && editTimer(timerId, (old) => setSeconds(old, value))))
    const getIds = () => [...new Set(items.map(getId))]
    $: typing.select([...new Set(items.map(getId))])
    onDestroy(typing.done)
    function typed(e: Event) {
        const field = e.currentTarget as HTMLInputElement
        const value = typing.done()
        field.value = formatTime(value ?? seconds)
    }
    function fieldKeydown(e: KeyboardEvent) {
        // don't clear or change what is on screen
        e.stopPropagation()
        const field = e.currentTarget as HTMLInputElement
        if (e.key === "Escape") {
            typing.cancel()
            field.value = formatTime(seconds)
        }
        if (e.key === "Enter" || e.key === "Escape") field.blur()
    }

    // AT THE END

    $: warnAt = timer?.warn ? timer.warnOffset || 30 : 0
    $: warnOptions = [{ value: 0, text: translateText("present.timer_off", $dictionary) }, ...WARN_TIMES.map((value) => ({ value, text: translateText(value === 60 ? "present.timer_minute_before" : "present.timer_seconds", $dictionary, [String(value)]) }))]
    const setWarn = (value: number) => change((old) => (value ? { ...old, warn: true, warnOffset: value, warnColor: old.warnColor || "#FF8000" } : { ...old, warn: false }))
    $: endOptions = [
        { value: "stop", text: translateText("present.timer_stop", $dictionary) },
        { value: "keep", text: translateText("present.timer_keep", $dictionary) }
    ]
    $: warnColor = readColor(timer?.warnColor, { color: "#FF8000", strength: 100 })
    $: overColor = readColor(timer?.overflowColor, { color: "#FF4136", strength: 100 })

    // TRY IT

    const LAST_SECONDS = 5
    function play(from: "start" | "last") {
        if (!timer) return
        const end = kind === "time" || kind === "event" || kind === "pco" ? 0 : Number(timer.end || 0)
        const full = kind === "minutes" || kind === "up" ? getStart(timer) : getCurrentTimerValue(timer, { id }, new Date(), $activeTimers)
        const time = from === "start" ? full : end + (end > full ? -LAST_SECONDS : LAST_SECONDS)
        startTry(id, from, Math.round(time), end, !!timer.overflow)
    }
    // another timer or slide is chosen
    $: tryKey = JSON.stringify([getTargetKey(target), indexes, id])
    $: if (tryKey) stopTry()
    onDestroy(stopTry)

    // LETTERS

    $: look = getLook(item)
    $: noLetters = disabled || look !== "numbers"
    $: styles = getStyles(item.style)

    let systemFonts: DropdownOptions = []
    onMount(async () => (systemFonts = await getSystemFontsList()))
    $: font = (styles["font-family"] || "CMGSans").split(",")[0].replace(/['"]/g, "").trim()
    $: fonts = mergeCustomFonts(systemFonts, [...$customFonts, ...showFonts]).map(({ label }) => label)
    $: fontList = fonts.includes(font) ? fonts : [font, ...fonts]

    $: color = readColor(styles.color, { color: "#FFFFFF", strength: 100 })

    const STYLES = [
        { value: "bold", key: "font-weight", icon: "bold", title: "edit._title_bold" },
        { value: "italic", key: "font-style", icon: "italic", title: "edit._title_italic" },
        { value: "underline", key: "text-decoration", icon: "underline", title: "edit._title_underline" },
        { value: "line-through", key: "text-decoration", icon: "strikethrough", title: "edit._title_strikethrough" }
    ]
    const hasStyle = (all: { [key: string]: string }, { key, value }: (typeof STYLES)[number]) => (all[key] || "").split(" ").includes(value)
    $: activeStyles = STYLES.filter((button) => hasStyle(styles, button)).map(({ value }) => value)
    function toggleStyle(pressed: string | number) {
        const button = STYLES.find(({ value }) => value === pressed)
        if (!button) return
        const isOn = !hasStyle(styles, button)

        changeItems((old) => {
            const others = (getStyles(old.style)[button.key] || "").split(" ").filter((a) => a && a !== "none" && a !== button.value)
            const value = [...others, ...(isOn ? [button.value] : [])].join(" ")
            return { ...old, style: addStyleString(old.style || "", [button.key, value || null]) }
        })
    }

    const SIDES = [
        { value: "left", icon: "alignLeft", title: "edit._title_left" },
        { value: "center", icon: "alignCenter", title: "edit._title_center" },
        { value: "right", icon: "alignRight", title: "edit._title_right" }
    ]
    $: side = getStyles(item.align)["text-align"] || "center"
    const setSide = (value: string | number) =>
        changeItems((old) => {
            const next = { ...old, align: `text-align: ${value};` }
            delete (next as any).alignX
            return next
        })

    $: padded = item.timer?.padding !== false
    const PADDING = [
        { value: "true", text: "05:00" },
        { value: "false", text: "5:00" }
    ]
    // only when there is an hour to show
    $: length = kind === "minutes" || kind === "up" ? Math.max(seconds, Number(timer?.end || 0)) : timer ? getCurrentTimerValue(timer, { id }, new Date(), $activeTimers) : 0
    $: hours = item.timer?.showHours !== false
    const HOURS = [
        { value: "true", text: "1:05:00" },
        { value: "false", text: "65:00" }
    ]

    // SPACING, OUTLINE AND SHADOW

    type Extra = "spacing" | "outline" | "shadow"
    let picked: Extra = "spacing"
    $: spacing = parseFloat(styles["letter-spacing"] || "") || 0
    $: outline = parseFloat(styles["-webkit-text-stroke-width"] || "") || 0
    $: outlineColor = readColor(styles["-webkit-text-stroke-color"], { color: "#000000", strength: 100 })
    $: shadow = readShadow(item.style)
    $: shadowColor = readColor(shadow.color, { color: "#000000", strength: 100 })

    $: extras = [
        { value: "spacing", text: `${translateText("edit.letter_spacing", $dictionary)} ${spacing}` },
        { value: "outline", text: `${translateText("present.timer_outline", $dictionary)} ${outline}` },
        { value: "shadow", text: `${translateText("present.timer_shadow", $dictionary)} ${shadow.soft}` }
    ]

    const setShadow = (values: Partial<Shadow>, isDrag = false) => changeItems((old) => ({ ...old, style: addStyleString(old.style || "", ["text-shadow", writeShadow({ ...readShadow(old.style), ...values })]) }), isDrag)
    const SHADOW_SLIDERS = [
        { key: "soft", name: "present.timer_soft", min: 0, max: 60 },
        { key: "x", name: "present.left_right", min: -40, max: 40 },
        { key: "y", name: "present.up_down", min: -40, max: 40 }
    ] as const

    const RESET_KEYS = { spacing: ["letter-spacing"], outline: ["-webkit-text-stroke-width", "-webkit-text-stroke-color"], shadow: ["text-shadow"] }
    const reset = () => changeItems((old) => ({ ...old, style: RESET_KEYS[picked].reduce((style, key) => addStyleString(style, [key, null]), old.style || "") }))

    // LOOKS LIKE

    const LOOKS: { value: Look; name: string }[] = [
        { value: "numbers", name: "present.timer_numbers" },
        { value: "line", name: "timer.line" },
        { value: "ring", name: "present.timer_ring" },
        { value: "circle", name: "present.timer_circle" }
    ]
</script>

<div class="timerTools editTools">
    <div class="layout">
        <div class="rows">
            <ToolRow name="present.timer_time">
                <div class="which">
                    <Icon id="timer" size={1.3} white />
                    <span class="name" data-title={name}>{name}</span>
                    {#if isFixed}
                        <span class="note">{translateText(KIND_WORDS[kind || ""] || "", $dictionary)}</span>
                    {:else}
                        <button type="button" class="link" bind:this={changeButton} {disabled} on:click={() => (listOpened = !listOpened)}><T id="present.change_picture" /></button>
                    {/if}
                    {#if timer}<button type="button" class="link" {disabled} on:click={openTimer}><T id="timer.edit" /></button>{/if}
                    {#if !isFixed}<button type="button" class="link" {disabled} on:click={newTimer}><T id="present.timer_new" /></button>{/if}
                </div>

                {#if timer && !isFixed}
                    <SegmentedButtons label="clock.type" options={kinds} active={[kind || ""]} {disabled} on:select={(e) => pickKind(e.detail)} />

                    {#if kind === "minutes"}
                        <div class="stepper">
                            <button type="button" aria-label="{translateText('timer.minutes', $dictionary)} -" {disabled} on:click={() => setMinutes(seconds - 60)}>−</button>
                            <input value={formatTime(seconds)} aria-label={translateText("timer.minutes", $dictionary)} {disabled} on:focus={(e) => e.currentTarget.select()} on:input={(e) => typing.type(getIds(), seconds, e.currentTarget.value)} on:keydown={fieldKeydown} on:blur={typed} />
                            <button type="button" aria-label="{translateText('timer.minutes', $dictionary)} +" {disabled} on:click={() => setMinutes(seconds + 60)}>+</button>
                        </div>
                        <SegmentedButtons label="timer.minutes" options={QUICK_MINUTES.map((value) => ({ value }))} active={[seconds / 60]} {disabled} on:select={(e) => setMinutes(Number(e.detail) * 60)} />
                    {:else if kind === "time"}
                        <label class="inline">
                            <span><T id="present.timer_ends_at" /></span>
                            <input class="box" type="time" value={timer.time || "12:00"} {disabled} on:change={(e) => e.currentTarget.value && setTimer({ time: e.currentTarget.value })} on:keydown|stopPropagation />
                        </label>
                    {:else if eventList.length}
                        <select class="box event" value={timer.event || ""} aria-label={translateText("timer.event", $dictionary)} {disabled} on:change={(e) => setTimer({ event: e.currentTarget.value })} on:keydown|stopPropagation>
                            {#each eventList as { value, label }}
                                <option {value}>{label}</option>
                            {/each}
                        </select>
                    {:else}
                        <span class="note"><T id="timer.no_events" /></span>
                    {/if}
                {/if}
            </ToolRow>

            <ToolRow name="present.timer_end">
                <div class="inline">
                    <span
                        ><T id="present.timer_change_color" />{#if warnAt && !WARN_TIMES.includes(warnAt)}<b> {translateText("present.timer_seconds", $dictionary, [String(warnAt)])}</b>{/if}</span
                    >
                    <SegmentedButtons label="present.timer_change_color" options={warnOptions} active={[warnAt]} disabled={disabled || !timer} on:select={(e) => setWarn(Number(e.detail))} />
                </div>
                <div class="inline" class:hidden={!warnAt}>
                    <ToolColor name="present.timer_change_color" color={warnColor.color} strength={warnColor.strength} {disabled} on:color={(e) => setTimer({ warnColor: writeColor({ color: e.detail, strength: warnColor.strength || 100 }) })} on:strength={(e) => setTimer({ warnColor: writeColor({ ...warnColor, strength: e.detail }) })} />
                    <button type="button" class="toggle" class:active={timer?.warnFlash} aria-pressed={!!timer?.warnFlash} {disabled} on:click={() => setTimer({ warnFlash: !timer?.warnFlash })}><T id="timer.flash" /></button>
                </div>

                <div class="inline">
                    <span><T id="present.timer_at_zero" /></span>
                    <SegmentedButtons label="present.timer_at_zero" options={endOptions} active={[timer?.overflow ? "keep" : "stop"]} disabled={disabled || !timer} on:select={(e) => setTimer({ overflow: e.detail === "keep" })} />
                    <div class:hidden={!timer?.overflow}>
                        <ToolColor name="present.timer_at_zero" color={overColor.color} strength={overColor.strength} {disabled} on:color={(e) => setTimer({ overflowColor: writeColor({ color: e.detail, strength: overColor.strength || 100 }) })} on:strength={(e) => setTimer({ overflowColor: writeColor({ ...overColor, strength: e.detail }) })} />
                    </div>
                </div>

                <div class="try">
                    <button type="button" disabled={!timer} on:click={() => ($timerTry ? stopTry() : play("start"))}>
                        <Icon id={$timerTry ? "stop" : "play"} size={0.9} white />
                        <T id={$timerTry ? "present.timer_stop" : "present.timer_play"} />
                    </button>
                    <button type="button" class:active={$timerTry?.from === "last"} disabled={!timer} on:click={() => play("last")}><T id="present.timer_last" /></button>
                </div>
            </ToolRow>

            <ToolRow name="present.timer_letters">
                <select class="box font" value={font} aria-label={translateText("present.font", $dictionary)} disabled={noLetters} on:change={(e) => setStyle("font-family", getFontName(e.currentTarget.value))} on:keydown|stopPropagation>
                    {#each fontList as label}
                        <option value={label}>{label}</option>
                    {/each}
                </select>
                <ToolColor name="present.timer_letters" color={color.color} strength={color.strength} disabled={noLetters} on:color={(e) => setStyle("color", writeColor({ color: e.detail, strength: color.strength || 100 }))} on:strength={(e) => setStyle("color", writeColor({ ...color, strength: e.detail }), true)} />
                <SegmentedButtons label="present.style" options={STYLES} active={activeStyles} disabled={noLetters} on:select={(e) => toggleStyle(e.detail)} />
                <SegmentedButtons label="present.left_right" options={SIDES} active={[side]} disabled={noLetters} on:select={(e) => setSide(e.detail)} />
                <SegmentedButtons label="timer.padding" options={PADDING} active={[String(padded)]} disabled={noLetters} on:select={(e) => setView({ padding: e.detail === "true" })} />
                {#if length >= 3600}
                    <div class="inline">
                        <span><T id="present.timer_over_hour" /></span>
                        <SegmentedButtons label="present.timer_over_hour" options={HOURS} active={[String(hours)]} disabled={noLetters} on:select={(e) => setView({ showHours: e.detail === "true" })} />
                    </div>
                {/if}

                <div class="extras">
                    <SegmentedButtons label="present.style" options={extras} active={[picked]} disabled={noLetters} on:select={(e) => (picked = e.detail === "outline" || e.detail === "shadow" ? e.detail : "spacing")} />

                    <div class="under">
                        {#if picked === "spacing"}
                            <div class="slider">
                                <ToolSlider title="edit.letter_spacing" value={spacing} min={-40} max={100} disabled={noLetters} on:input={(e) => setStyle("letter-spacing", `${e.detail}px`, true)} on:change={(e) => setStyle("letter-spacing", `${e.detail}px`)} />
                            </div>
                        {:else if picked === "outline"}
                            <div class="slider">
                                <ToolSlider title="present.timer_outline" value={outline} min={0} max={40} disabled={noLetters} on:input={(e) => setStyle("-webkit-text-stroke-width", `${e.detail}px`, true)} on:change={(e) => setStyle("-webkit-text-stroke-width", `${e.detail}px`)} />
                            </div>
                            <ToolColor name="present.timer_outline" color={outlineColor.color} strength={outlineColor.strength} disabled={noLetters} on:color={(e) => setStyle("-webkit-text-stroke-color", writeColor({ color: e.detail, strength: outlineColor.strength || 100 }))} on:strength={(e) => setStyle("-webkit-text-stroke-color", writeColor({ ...outlineColor, strength: e.detail }), true)} />
                        {:else}
                            {#each SHADOW_SLIDERS as { key, name: sliderName, min, max }}
                                <div class="inline short">
                                    <span><T id={sliderName} /> <b>{shadow[key]}</b></span>
                                    <ToolSlider title={sliderName} value={shadow[key]} {min} {max} disabled={noLetters} on:input={(e) => setShadow({ [key]: e.detail }, true)} on:change={(e) => setShadow({ [key]: e.detail })} />
                                </div>
                            {/each}
                            <ToolColor name="present.timer_shadow" color={shadowColor.color} strength={shadowColor.strength} disabled={noLetters} on:color={(e) => setShadow({ color: writeColor({ color: e.detail, strength: shadowColor.strength || 100 }) })} on:strength={(e) => setShadow({ color: writeColor({ ...shadowColor, strength: e.detail }) }, true)} />
                        {/if}
                        <button type="button" class="link" disabled={noLetters} on:click={reset}><T id="actions.reset" /></button>
                    </div>
                </div>
            </ToolRow>
        </div>

        <div class="looks">
            <span class="title"><T id="present.timer_looks" /></span>
            <div class="tiles">
                {#each LOOKS as { value, name: lookName }}
                    <button type="button" class="tile" class:active={look === value} aria-pressed={look === value} {disabled} on:click={() => changeItems((old) => setLook(old, value))}>
                        <span class="drawing">
                            {#if value === "numbers"}5:00{:else}<i class={value} />{/if}
                        </span>
                        <span class="lookName"><T id={lookName} /></span>
                    </button>
                {/each}
            </div>
        </div>
    </div>

    {#if listOpened && changeButton}
        <TimerList anchor={changeButton} selected={id} on:pick={(e) => useTimer(e.detail)} on:add={newTimer} on:close={() => (listOpened = false)} />
    {/if}
</div>

<style>
    .timerTools {
        container-type: inline-size;
        /* the windows are placed in it */
        position: relative;
    }
    .layout {
        display: flex;
        align-items: flex-start;
    }
    .rows {
        flex: 1;
        min-width: 0;
    }
    @container (max-width: 1080px) {
        .layout {
            flex-direction: column;
        }
        .rows {
            align-self: stretch;
        }
    }

    /* the rows have their own names */
    .rows :global(.control .label),
    .rows :global(.toolColor .label) {
        display: none;
    }

    .which,
    .inline,
    .under {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
    }
    .which {
        gap: 12px;
    }
    .name {
        max-width: 180px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 0.9em;
    }
    .inline > span,
    .note {
        font-size: 0.8em;
        opacity: 0.8;
        white-space: nowrap;
    }
    /* keeps its place */
    .hidden {
        visibility: hidden;
    }

    button,
    input,
    select {
        font: inherit;
        font-size: 0.85em;
        color: var(--text);
    }
    button {
        cursor: pointer;
    }
    button:disabled,
    input:disabled,
    select:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .link {
        flex-shrink: 0;
        color: var(--secondary);
        background: none;
        border: none;
    }
    .link:hover:not(:disabled) {
        text-decoration: underline;
    }

    .box,
    .toggle,
    .stepper,
    .try {
        height: 32px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .box {
        padding: 0 8px;
    }
    .font {
        width: 140px;
    }
    .event {
        max-width: 320px;
    }
    .toggle {
        padding: 0 12px;
    }
    .toggle.active,
    .try button.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }

    .stepper,
    .try {
        display: flex;
        overflow: hidden;
    }
    .stepper button {
        width: 32px;
        font-size: 1.1em;
        background: none;
        border: none;
    }
    .stepper input {
        width: 64px;
        text-align: center;
        background: none;
        border: none;
        border-inline: 1px solid var(--primary-lighter);
        user-select: text;
    }
    .try button {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 12px;
        background: none;
        border: none;
    }
    .try button + button {
        border-inline-start: 1px solid var(--primary-lighter);
    }
    .try button:hover:not(.active, :disabled),
    .stepper button:hover:not(:disabled),
    .toggle:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }

    .extras {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        max-width: 100%;
    }
    .under {
        flex-wrap: wrap;
        gap: 8px 14px;
        min-height: 32px;
    }
    .slider {
        width: 240px;
    }
    .short :global(.toolSlider) {
        width: 76px;
    }

    .looks {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 9px 14px;
        padding-inline-start: 14px;
        border-inline-start: 1px solid var(--primary-lighter);
    }
    @container (max-width: 1080px) {
        .looks {
            padding: 0;
            border: none;
        }
    }
    .title {
        font-size: 0.72em;
        opacity: 0.8;
    }
    .tiles {
        display: flex;
        gap: 4px;
    }
    .tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        width: 78px;
        height: 64px;
        padding: 6px 4px;

        background-color: black;
        border: 2px solid transparent;
        border-radius: 5px;
    }
    .tile.active {
        border-color: var(--secondary);
    }
    .drawing {
        flex: 1;
        display: flex;
        align-items: center;
        font-weight: bold;
        font-size: 1.1em;
    }
    .drawing i {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: conic-gradient(white 70%, #444 0);
    }
    .drawing i.line {
        width: 56px;
        height: 7px;
        border-radius: 0;
        background: white;
    }
    .drawing i.ring {
        -webkit-mask: radial-gradient(farthest-side, #0000 60%, #000 62%);
        mask: radial-gradient(farthest-side, #0000 60%, #000 62%);
    }
    .lookName {
        font-size: 0.75em;
        font-weight: 600;
    }
</style>
