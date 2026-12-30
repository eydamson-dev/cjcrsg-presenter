<script lang="ts">
    import { activePopup, dictionary, outputs, popupData, scriptureSettings, styles, templates } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getFirstActiveOutput } from "../helpers/output"
    import { changeScriptureText, getScriptureText, type ScripturePart } from "../present/scriptureLook"
    import SegmentedButtons from "../present/SegmentedButtons.svelte"
    import { getSlideBackground, type SlideBackground } from "../present/slideBackground"
    import SongTools from "../present/SongTools.svelte"
    import { canChangeTemplate } from "../present/templateBackgrounds"
    import TemplateButton from "../present/TemplateButton.svelte"
    import TextControls from "../present/TextControls.svelte"
    import { readTextStyles, type TextChange } from "../present/textStyles"
    import { autoSizeChange, type ToolChange } from "../present/textTools"
    import { chooseScriptureTemplate, editScriptureTemplate, getOutputTemplate, getScripturePreview } from "./scriptureTemplate"

    // The text of all scripture, and of the scripture in the open service.

    export let templateId: string

    $: template = $templates[templateId]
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
        <TemplateButton label="info.template" {templateId} disabled={hasOutputTemplate} on:choose={changeTemplate} on:edit={editScriptureTemplate} />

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

    <TextControls styles={readTextStyles(item || undefined)} {background} floating disabled={isLocked || !item} autoSize={item?.textFit || "none"} on:autoSize={(e) => change(autoSizeChange(e.detail))} on:change={(e) => change(e.detail)} />
    {#if shownItem}
        <SongTools item={shownItem} noList disabled={isLocked || !item} on:change={(e) => change(e.detail.change, e.detail.defaultStyle)} />
    {/if}
</div>

<style>
    /* two rows: the template, what is changed, font, size and color, and then the rest */
    .textTools {
        --font-min-width: 100px;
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

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .textTools > :global(.songTools) {
            padding-bottom: 8px;
        }
    }
</style>
