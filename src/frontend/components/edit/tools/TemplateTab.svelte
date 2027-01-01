<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Item, TemplateSettings } from "../../../../types/Show"
    import { activePopup, dictionary, overlays, popupData, templates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { clone, keysToID, sortByName } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import ItemButtons from "../../present/ItemButtons.svelte"
    import SegmentedButtons from "../../present/SegmentedButtons.svelte"
    import ToolRow from "../../present/ToolRow.svelte"
    import { setTemplateSettings } from "../templateSettings"

    // the Template tab of a template, and the Overlay tab of an overlay

    /** empty for an overlay, which has only its items */
    export let templateId = ""
    export let items: Item[]
    export let chosen: number[]
    export let disabled = false

    const dispatch = createEventDispatcher<{ pick: { index: number; add: boolean }; order: number[] }>()

    let settings: TemplateSettings = {}
    $: settings = clone($templates[templateId]?.settings || {})

    function set(values: TemplateSettings) {
        if (!disabled) setTemplateSettings(templateId, values)
    }

    // MODE

    // "text" from FreeShow lights none of them
    $: modes = [
        { value: "default", text: translateText("example.default", $dictionary) },
        { value: "scripture", text: translateText("tabs.scripture", $dictionary) },
        { value: "item", text: translateText("tools.item", $dictionary) }
    ]
    $: mode = settings.mode || "default"

    // WORDS

    const MAX = 100
    const NUMBERS = [
        { key: "maxLinesPerSlide", label: "edit.max_lines_per_slide" },
        { key: "breakLongLines", label: "present.words_per_line" }
    ] as const
    type NumberKey = (typeof NUMBERS)[number]["key"]

    const setNumber = (key: NumberKey, value: number) => set({ [key]: Math.max(0, Math.min(MAX, Math.round(value))) } as TemplateSettings)

    function typed(input: HTMLInputElement, key: NumberKey) {
        const value = Number(input.value.trim() || NaN)
        if (!isNaN(value)) setNumber(key, value)
        // what is stored, also when the typed one is not a number or too high
        input.value = String($templates[templateId]?.settings?.[key] || 0)
    }

    function numberKeydown(e: KeyboardEvent, key: NumberKey) {
        const input = e.currentTarget as HTMLInputElement
        if (e.key === "Escape") input.value = String(settings[key] || 0)
        if (e.key === "Enter" || e.key === "Escape") input.blur()
    }

    // EXTRA

    $: overlayList = sortByName(keysToID($overlays)).filter((a) => a.name)
    $: overlayId = settings.overlayId || ""
    // it can be removed, or have no name
    $: isOtherOverlay = !!overlayId && !overlayList.some((a) => a.id === overlayId)

    $: firstId = settings.firstSlideTemplate || ""
    $: firstName = !firstId ? translateText("present.same_template", $dictionary) : $templates[firstId] ? $templates[firstId].name || translateText("main.unnamed", $dictionary) : "—"

    function chooseFirstSlide() {
        // the template that is open now, also if another one is opened meanwhile
        const id = templateId
        popupData.set({ active: firstId, allowEmpty: true, trigger: (value?: string) => setTemplateSettings(id, { firstSlideTemplate: value || "" }) })
        activePopup.set("select_template")
    }

    function styleOverwrites() {
        popupData.set({ templateId })
        activePopup.set("template_style_overrides")
    }
</script>

{#if templateId}
    <ToolRow name="actions.mode">
        <div class="mode">
            <SegmentedButtons label="actions.mode" options={modes} active={[mode]} {disabled} on:select={(e) => set({ mode: e.detail === "scripture" || e.detail === "item" ? e.detail : "default" })} />
        </div>
    </ToolRow>
{/if}

<ToolRow name="present.items">
    {#if items.length}
        <ItemButtons buttons={items.map((item, i) => ({ item, index: i }))} active={chosen} canArrange hasSlideMenu={false} {disabled} on:pick={(e) => dispatch("pick", e.detail)} on:order={(e) => dispatch("order", e.detail)} />
        <span class="tip"><T id="present.click_to_select" /></span>
    {:else}
        <span class="tip"><T id="present.nothing_on_it" /></span>
    {/if}
</ToolRow>

{#if templateId && mode !== "scripture"}
    <ToolRow name="present.words">
        <!-- FreeShow can have stored these as text -->
        {#each NUMBERS as { key, label } (key)}
            {@const value = Number(settings[key]) || 0}
            {@const name = translateText(label, $dictionary)}
            <div class="pair">
                <span class="name">{name}</span>
                <div class="stepper">
                    <button type="button" aria-label="{name} -" disabled={disabled || value <= 0} on:click={() => setNumber(key, value - 1)}>−</button>
                    <input {value} inputmode="numeric" aria-label={name} {disabled} on:focus={(e) => e.currentTarget.select()} on:keydown|stopPropagation={(e) => numberKeydown(e, key)} on:blur={(e) => typed(e.currentTarget, key)} />
                    <button type="button" aria-label="{name} +" disabled={disabled || value >= MAX} on:click={() => setNumber(key, value + 1)}>+</button>
                </div>
            </div>
        {/each}
    </ToolRow>
{/if}

{#if templateId}
    <ToolRow name="present.extra">
        <div class="pair">
            <span class="name"><T id="present.overlay" /></span>
            <select class="box list" value={overlayId} aria-label={translateText("present.overlay", $dictionary)} {disabled} on:change={(e) => set({ overlayId: e.currentTarget.value })} on:keydown|stopPropagation>
                <option value=""><T id="main.none" /></option>
                {#if isOtherOverlay}<option value={overlayId}>—</option>{/if}
                {#each overlayList as overlay (overlay.id)}
                    <option value={overlay.id}>{overlay.name}</option>
                {/each}
            </select>
        </div>

        <div class="pair">
            <span class="name"><T id="present.first_slide" /></span>
            <button type="button" class="box list choose" data-title={firstName} {disabled} on:click={chooseFirstSlide}>
                <span>{firstName}</span>
                <i />
            </button>
        </div>

        {#if firstId}
            <button type="button" class="box toggle" class:active={settings.createFirstSlide} aria-pressed={!!settings.createFirstSlide} {disabled} on:click={() => set({ createFirstSlide: !settings.createFirstSlide })}><T id="settings.always_place_empty_slide_first" /></button>
        {/if}

        <button type="button" class="box" {disabled} on:click={styleOverwrites}><T id="present.style_overwrites" /></button>
    </ToolRow>
{/if}

<style>
    .tip {
        font-size: 0.82em;
        opacity: 0.8;
    }

    /* the row has the name */
    .mode :global(.label) {
        display: none;
    }

    .pair {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
        margin-inline-end: 18px;
    }
    .name {
        font-size: 0.8em;
        opacity: 0.8;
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

    .box,
    .stepper {
        height: 32px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .box {
        padding: 0 12px;
    }
    .box:hover:not(.active, :disabled),
    .stepper button:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .toggle.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
    }

    .list {
        width: 188px;
        padding: 0 8px;
    }
    .choose {
        display: flex;
        align-items: center;
        gap: 7px;
    }
    .choose span {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-align: start;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    i {
        flex-shrink: 0;
        border: 4px solid transparent;
        border-top: 5px solid var(--text);
        border-bottom: none;
        opacity: 0.7;
    }

    .stepper {
        display: flex;
        flex-shrink: 0;
        overflow: hidden;
    }
    .stepper button {
        width: 34px;
        font-size: 1.1em;
        background: none;
        border: none;
    }
    .stepper input {
        width: 46px;
        text-align: center;
        background: none;
        border: none;
        border-inline: 1px solid var(--primary-lighter);
        user-select: text;
    }

    @media screen and (max-width: 1150px) {
        .list {
            width: 140px;
        }
        .pair {
            gap: 8px;
            margin-inline-end: 0;
        }
    }
</style>
