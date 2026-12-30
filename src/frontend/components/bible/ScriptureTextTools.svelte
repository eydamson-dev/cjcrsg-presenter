<script lang="ts">
    import { activePopup, dictionary, outputs, popupData, scriptureSettings, styles, templates } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getFirstActiveOutput } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { changeScriptureText, getScriptureText, type ScripturePart } from "../present/scriptureLook"
    import SegmentedButtons from "../present/SegmentedButtons.svelte"
    import { getSlideBackground, type SlideBackground } from "../present/slideBackground"
    import SongTools from "../present/SongTools.svelte"
    import { canChangeTemplate } from "../present/templateBackgrounds"
    import TextControls from "../present/TextControls.svelte"
    import { readTextStyles, type TextChange } from "../present/textStyles"
    import type { ToolChange } from "../present/textTools"
    import { chooseScriptureTemplate, editScriptureTemplate, getOutputTemplate, getScripturePreview } from "./scriptureTemplate"

    // The text of all scripture, and of the scripture in the open service.

    export let templateId: string

    $: template = $templates[templateId]
    $: name = template?.name || translateText("main.unnamed", $dictionary)
    $: isLocked = [$templates] && !canChangeTemplate(templateId)
    $: hasOutputTemplate = [$outputs, $styles] && !!getOutputTemplate()

    function changeTemplate() {
        popupData.set({ active: templateId, id: "scripture_drawer", trigger: (id: string) => chooseScriptureTemplate(id) })
        activePopup.set("select_template")
    }

    // TEXT

    let part: ScripturePart = "verse"
    $: item = [templateId, $templates, $scriptureSettings] && getScriptureText(part)
    // the buttons keep their place when the template has no reference
    $: shownItem = item || ([$templates] && getScriptureText("verse"))

    async function change(value: ToolChange | TextChange, defaultStyle = "") {
        if (isLocked) return
        if (!(await changeScriptureText(part, value, defaultStyle))) newToast("present.scripture_text_not_changed")
    }

    // what the suggested colors have to be read on
    $: styleColor = $styles[getFirstActiveOutput($outputs)?.style || ""]?.background || ""
    let background: SlideBackground = { type: "color", color: "#000000" }
    $: backgroundKey = JSON.stringify([template?.settings?.backgroundPath, template?.settings?.backgroundMedia, template?.settings?.backgroundColor, styleColor])
    $: loadBackground(backgroundKey)
    async function loadBackground(key: string) {
        const { show, layoutSlides } = getScripturePreview(template?.settings)
        const newBackground = await getSlideBackground(show, layoutSlides, 0, styleColor)
        if (key === backgroundKey) background = newBackground
    }
</script>

<div class="textTools">
    <div class="head">
        <div class="template">
            <span class="label"><T id="info.template" /></span>
            <div class="chosen">
                <span class="name" data-title={name}>{name}</span>
                <button type="button" class="link" disabled={hasOutputTemplate} on:click={changeTemplate}><T id="present.change_picture" /></button>
                <button type="button" class="link" on:click={editScriptureTemplate}><T id="titlebar.edit" /></button>
            </div>
        </div>

        <SegmentedButtons
            label="present.change_text_of"
            options={[
                { value: "verse", text: translateText("present.verse", $dictionary) },
                { value: "reference", text: translateText("present.reference", $dictionary) }
            ]}
            active={[part]}
            on:select={(e) => (part = e.detail === "reference" ? "reference" : "verse")}
        />
    </div>
    <span class="nextRow" />

    <TextControls styles={readTextStyles(item || undefined)} {background} floating disabled={isLocked || !item} on:change={(e) => change(e.detail)} />
    {#if shownItem}
        <SongTools item={shownItem} noList disabled={isLocked || !item} on:change={(e) => change(e.detail.change, e.detail.defaultStyle)} />
    {/if}
</div>

<style>
    /* two rows: the template, what is changed, font, size and color, and then the rest */
    .textTools {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
    }
    .head {
        order: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 8px 14px;
        padding: 8px 0 0 14px;
    }
    .textTools > :global(.controls) {
        order: 2;
        flex: 1 1 400px;
        min-width: 0;
    }
    .nextRow {
        order: 3;
        flex: 0 0 100%;
    }
    .textTools > :global(.controls.second) {
        order: 4;
        flex: 0 1 auto;
        padding-inline-end: 0;
    }
    .textTools > :global(.songTools) {
        /* its windows are not cut off by the area that scrolls */
        position: static;
        order: 5;
        padding-bottom: 10px;
    }

    .template {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }
    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }
    .chosen {
        display: flex;
        align-items: center;
        gap: 12px;
        height: 32px;
    }
    .name {
        max-width: 180px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 0.9em;
        font-weight: 600;
    }
    .link {
        flex-shrink: 0;
        padding: 0;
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

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .label {
            display: none;
        }
        .textTools > :global(.songTools) {
            padding-bottom: 8px;
        }
    }
</style>
