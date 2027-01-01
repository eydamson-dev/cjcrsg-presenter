<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Media } from "../../../types/Show"
    import { dictionary, playerVideos, scriptureSettings, showsCache, templates } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getScriptureTemplateId } from "../drawer/bible/scripture"
    import { openDrawer } from "../edit/scripts/edit"
    import { GetLayout } from "../helpers/get"
    import { getBackgroundName } from "../helpers/backgroundName"
    import { encodeFilePath, getMedia, mediaSize } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import { getTemplateBackground } from "../helpers/templateBackground"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { canReset, getBackgroundControls, getBackgroundKind, getControlSlide, getResetChange, type BackgroundControl } from "./backgroundControls"
    import BackgroundLooks from "./BackgroundLooks.svelte"
    import { changeStyle, SIZES, STYLE_LIMITS } from "./backgroundStyle"
    import { applyBackground, storeTypedWords } from "./backgroundTarget"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import { setBackgroundStyle } from "./setBackground"
    import { getShownBackgrounds, type BackgroundChange } from "./slideBackgrounds"
    import { removeTemplateBackground, setScriptureBackgroundStyle, setTemplateBackgroundStyle } from "./templateBackgrounds"

    // The background of a song, of some slides, of all scripture, or of one template: two rows of controls, with the looks at the side.
    // The slot is after them. In a presentation the rows have names, and the slot "for" is under the looks.

    export let layout: "song" | "slides" = "song"

    /** empty for scripture that is not a show */
    export let showId = ""
    /** only this template is changed, without a show */
    export let templateId = ""
    /** places in the arrangement. A song uses "all" */
    export let indexes: number[] | "all" = "all"
    export let openIndex = 0
    export let isScripture = false
    export let disabled = false
    /** only the slot is shown, not the controls */
    export let folded = false

    const isNamed = layout === "slides"

    $: show = $showsCache[showId]
    $: layoutId = show?.settings?.activeLayout || ""
    $: layoutSlides = show ? GetLayout(showId, layoutId) : []
    $: shown = show?.layouts?.[layoutId] ? getShownBackgrounds({ layouts: show.layouts, media: show.media || {}, slides: show.slides }, layoutId) : []
    $: index = getControlSlide(layoutSlides, shown, indexes, openIndex)

    $: ownTemplate = templateId ? $templates[templateId] : null
    $: templateBackground = templateId ? getTemplateBackground(ownTemplate?.settings) : !showId && isScripture && [$templates, $scriptureSettings] ? getTemplateBackground($templates[getScriptureTemplateId()]?.settings) : null
    $: media = (showId ? shown[index] : templateBackground) || null

    $: path = media?.path || media?.id || ""
    $: kind = getBackgroundKind(media, $playerVideos)
    $: controls = getBackgroundControls(kind, isScripture || !!templateId)
    $: style = changeStyle(media?.style) || {}
    $: name = getBackgroundName(media, $playerVideos)

    // SMALL PICTURE

    let picture = ""
    let tries = 0
    let retry: NodeJS.Timeout | null = null
    onDestroy(() => {
        if (retry) clearTimeout(retry)
    })

    let picturePath = ""
    $: if (path !== picturePath) newPicture()
    function newPicture() {
        if (retry) clearTimeout(retry)
        retry = null
        picturePath = path
        tries = 0
        picture = ""
        loadPicture(path, media)
    }

    async function loadPicture(filePath: string, item: Media | null) {
        const itemKind = getBackgroundKind(item, $playerVideos)
        let source = ""
        if (itemKind === "online") {
            const video = $playerVideos[filePath] || (item as any)?.data
            if (video?.type === "youtube") source = `https://i.ytimg.com/vi/${video.id}/sddefault.jpg`
            else if (video?.type === "vimeo") source = `https://vumbnail.com/${video.id}_medium.jpg`
        } else if (itemKind === "picture" || itemKind === "video") {
            const thumbnail = (await getMedia(filePath, mediaSize.drawerSize))?.thumbnail
            if (thumbnail) source = encodeFilePath(thumbnail)
        }

        if (filePath === picturePath) picture = source
    }

    // a small picture that was just made might not be there yet
    function pictureFailed() {
        if (retry || tries >= 3) return
        const failed = picture
        picture = ""
        retry = setTimeout(() => {
            retry = null
            tries++
            if (path === picturePath) picture = failed
        }, 700)
    }

    // CHANGES

    async function change(values: BackgroundChange) {
        if (disabled) return

        let changed: boolean
        if (templateId || isScripture) {
            const { loop: _loop, ...styleChange } = values
            changed = templateId ? setTemplateBackgroundStyle(templateId, styleChange) : await setScriptureBackgroundStyle(styleChange)
        } else {
            storeTypedWords(showId)
            changed = setBackgroundStyle(showId, indexes, values)
        }
        if (!changed) newToast("toast.background_not_changed")
    }

    function remove() {
        if (templateId) return removeTemplateBackground(templateId)

        const type = isScripture ? "scripture" : indexes === "all" ? "song" : "presentation"
        applyBackground({ type: "none" }, "ticked", { type, showId })
    }

    const openMedia = () => openDrawer("media")

    // CONTROLS

    $: sizes = [
        { value: "auto", text: translateText("settings.auto", $dictionary) },
        { value: "cover", text: translateText("media.cover", $dictionary) },
        { value: "contain", text: translateText("media.contain", $dictionary) },
        { value: "fill", text: translateText("media.fill", $dictionary) },
        { value: "blur", text: translateText("present.blur_fill", $dictionary) },
        { value: "original", text: translateText("present.original_size", $dictionary) }
    ]
    const HORIZONTAL = [
        { value: 0, icon: "placeLeft", title: "edit._title_left" },
        { value: 50, icon: "placeCenter", title: "edit._title_center" },
        { value: 100, icon: "placeRight", title: "edit._title_right" }
    ]
    const VERTICAL = [
        { value: 0, icon: "alignTop", title: "edit._title_top" },
        { value: 50, icon: "alignMiddle", title: "edit._title_center" },
        { value: 100, icon: "alignBottom", title: "edit._title_bottom" }
    ]
    const FLIP = [
        { value: "flipX", icon: "flip_horizontal", title: "media.flip_horizontally" },
        { value: "flipY", icon: "flip_vertical", title: "media.flip_vertically" }
    ]

    // "auto" is the setting of the output
    const selectSize = (value: string | number) => change({ size: SIZES.find((size) => size === value) })

    type SliderKey = keyof typeof STYLE_LIMITS
    const SLIDERS: { key: SliderKey; name: string; unit: string; min?: number; max?: number; step?: number }[] = [
        { key: "dim", name: "present.dim", unit: "%" },
        { key: "opacity", name: "edit.opacity", unit: "%" },
        { key: "blur", name: "filter.blur", unit: "" },
        { key: "zoom", name: "actions.zoom", unit: "%" },
        { key: "contrast", name: "filter.contrast", unit: "%" },
        { key: "saturation", name: "present.color_strength", unit: "%" },
        // faster than this is no use behind words
        { key: "speed", name: "media.speed", unit: "x", min: 0.25, max: 4, step: 0.25 }
    ]
    $: sliders = SLIDERS.filter(({ key }) => controls.includes(key as BackgroundControl))

    function slid(key: SliderKey, e: Event) {
        change({ [key]: Number((e.target as HTMLInputElement).value) })
    }

    // the arrow keys move the slider, and not the slide on the screen
    function sliderKeydown(e: KeyboardEvent) {
        if (e.ctrlKey || e.metaKey) return
        e.stopPropagation()
        if (e.key === "Escape") (e.target as HTMLInputElement).blur()
    }
</script>

{#if !media}
    <div class="empty">
        <p><T id="present.no_picture" /></p>
        <MaterialButton variant="contained" icon="image" style="padding: 9px 18px;" {disabled} on:click={openMedia}><T id="present.open_media" /></MaterialButton>
    </div>
{:else}
    {#if !folded}
        <!-- "editTools" keeps the slides that are selected -->
        <div class="bar editTools" class:named={isNamed}>
            <div class="fit">
                <div class="rows" class:disabled inert={disabled || undefined}>
                    <div class="row">
                        {#if isNamed}<span class="rowName"><T id="drawer.picture" /></span>{/if}
                        <div class="control fileControl">
                            <span class="label"><T id="drawer.picture" /></span>
                            <div class="file">
                                {#if picture}<img src={picture} alt="" draggable="false" on:error={pictureFailed} />{/if}
                                <div class="fileText">
                                    <span class="name" data-title={name}>{name}</span>
                                    <span class="fileLinks">
                                        <button type="button" class="link" on:click={openMedia}><T id="present.change_picture" /></button>
                                        <button type="button" class="link" on:click={remove}><T id="actions.remove" /></button>
                                    </span>
                                </div>
                            </div>
                        </div>

                        {#if controls.includes("size")}
                            <SegmentedButtons label="present.size" options={sizes} active={[style.size || "auto"]} {disabled} on:select={(e) => selectSize(e.detail)} />
                        {/if}
                        {#if isNamed}
                            <span class="nextRow" />
                            <span class="rowName"><T id="present.place" /></span>
                        {/if}
                        {#if controls.includes("size")}
                            <SegmentedButtons label="present.left_right" options={HORIZONTAL} active={[style.x ?? 50]} {disabled} on:select={(e) => change({ x: Number(e.detail) })} />
                            <SegmentedButtons label="present.up_down" options={VERTICAL} active={[style.y ?? 50]} {disabled} on:select={(e) => change({ y: Number(e.detail) })} />
                        {/if}
                        <SegmentedButtons label="media.flip" options={FLIP} active={FLIP.filter(({ value }) => (value === "flipX" ? style.flipX : style.flipY)).map(({ value }) => value)} {disabled} on:select={(e) => change(e.detail === "flipX" ? { flipX: !style.flipX } : { flipY: !style.flipY })} />
                    </div>

                    <div class="row">
                        {#each sliders as { key, name: label, unit, min, max, step } (key)}
                            {@const value = style[key] ?? STYLE_LIMITS[key][2]}
                            <label class="slider">
                                <span class="label">
                                    <span class="sliderName" data-title={translateText(label, $dictionary)}><T id={label} /></span>
                                    <b>
                                        {#if key === "blur" && !value}<T id="present.blur_off" />{:else}{value}{unit}{/if}
                                    </b>
                                </span>
                                <input type="range" min={min ?? STYLE_LIMITS[key][0]} max={max ?? STYLE_LIMITS[key][1]} step={step ?? 1} {value} {disabled} on:input={(e) => slid(key, e)} on:keydown={sliderKeydown} />
                            </label>
                        {/each}

                        {#if controls.includes("loop")}
                            <SegmentedButtons label="media._loop" options={[{ value: "loop", icon: "loop", title: "media._loop" }]} active={media.loop === false ? [] : ["loop"]} {disabled} on:select={() => change({ loop: media?.loop === false })} />
                        {/if}

                        <button type="button" class="link reset" disabled={disabled || !canReset(media, controls)} on:click={() => change(getResetChange(controls))}><T id="actions.reset" /></button>
                    </div>
                </div>

                <div class="sideLooks">
                    <BackgroundLooks small {picture} active={style.look || "normal"} {disabled} on:select={(e) => change({ look: e.detail })} on:failed={pictureFailed} />
                    <slot name="for" />
                </div>
            </div>
        </div>
    {/if}

    <slot {index} />
{/if}

<style>
    .empty {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 16px 14px;
        text-align: center;
    }
    .empty p {
        white-space: normal;
        opacity: 0.8;
    }

    /* it scrolls when the slide under it would get too small */
    .bar {
        container-type: inline-size;
        display: block;
        flex: 0 1 auto;
        min-height: 64px;
        overflow: hidden auto;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .fit {
        display: flex;
    }
    .sideLooks {
        display: contents;
    }
    .named .sideLooks {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
    }
    .named .sideLooks > :global([slot="for"]) {
        margin: auto 14px 10px;
        text-align: end;
    }
    .bar .rows {
        flex: 1;
        min-width: 0;
    }
    @container (max-width: 1080px) {
        .fit {
            flex-direction: column;
        }
        .bar .rows {
            flex: none;
            padding-bottom: 0;
        }
        .named .sideLooks > :global([slot="for"]) {
            margin-top: 0;
            text-align: start;
        }
    }

    .rows {
        container-type: inline-size;
        flex-shrink: 0;
        padding-bottom: 12px;
        background-color: var(--primary);
    }
    .rows.disabled {
        opacity: 0.5;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 12px 22px;
        padding: 10px 14px 0;
    }
    .row :global(.control) {
        max-width: 100%;
    }
    .row :global(.buttons) {
        flex-wrap: wrap;
        height: auto;
        min-height: 32px;
    }
    .row :global(.buttons button) {
        min-height: 30px;
        padding-inline: 11px;
    }

    /* the rows of a presentation: a name in front, and the labels beside their buttons */
    .bar.named {
        border-bottom: none;
    }
    .rowName {
        flex: 0 0 75px;
        overflow-wrap: anywhere;
        font-size: 0.86em;
        font-weight: 600;
    }
    .nextRow {
        flex: 0 0 100%;
        height: 1px;
        background-color: color-mix(in srgb, var(--primary-lighter) 60%, transparent);
    }
    .named .row {
        align-items: center;
        gap: 9px 16px;
    }
    .named .row + .row {
        margin-top: 9px;
        border-top: 1px solid color-mix(in srgb, var(--primary-lighter) 60%, transparent);
    }
    .named .row :global(.control) {
        flex-direction: row;
        align-items: center;
        gap: 8px;
    }
    .named .row :global(.control .label) {
        display: block;
    }
    .named .fileControl > .label {
        display: none !important;
    }
    .named .reset {
        align-self: flex-end;
    }

    .control {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }
    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }

    .file {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        height: 32px;
    }
    .file img {
        height: 32px;
        max-width: 64px;
        object-fit: cover;
        border-radius: 3px;
    }
    .name {
        min-width: 0;
        max-width: 180px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 0.9em;
    }

    .link {
        flex-shrink: 0;
        font: inherit;
        font-size: 0.85em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .link:hover:not(:disabled) {
        text-decoration: underline;
    }
    .link:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .reset {
        padding-bottom: 8px;
    }

    .slider {
        display: flex;
        flex-direction: column;
        gap: 3px;
        flex: 1 1 80px;
        min-width: 0;
        max-width: 176px;
    }
    .sliderName {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .fileText,
    .fileLinks {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
    }
    .slider .label {
        display: flex;
        justify-content: space-between;
        gap: 8px;
    }
    .slider input {
        width: 100%;
        height: 30px;
        margin: 0;
        accent-color: var(--secondary);
        cursor: pointer;
    }
    .slider input:disabled {
        cursor: default;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .row {
            gap: 8px 14px;
            padding-top: 8px;
        }
        .row :global(.buttons) {
            min-height: 30px;
        }
        .row :global(.buttons button) {
            min-height: 28px;
            padding-inline: 7px;
        }
        .control .label {
            display: none;
        }
        .slider input {
            height: 22px;
        }
    }

    /* still two rows next to the service list and the screen */
    @container (max-width: 1080px) {
        .row {
            gap: 8px;
        }
        .row :global(.buttons button) {
            min-width: 24px;
            padding-inline: 5px;
            font-size: 0.75em;
        }
        .file {
            gap: 7px;
        }
        .fileText {
            flex-direction: column;
            align-items: flex-start;
            gap: 0;
            line-height: 1.25;
        }
        .fileLinks {
            gap: 8px;
        }
        .fileLinks .link {
            padding: 0;
            font-size: 0.75em;
        }
        .name {
            max-width: 100px;
            font-size: 0.8em;
        }
    }
</style>
