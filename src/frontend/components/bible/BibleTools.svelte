<script lang="ts">
    import { drawerTabsData, outputs, scriptures, scriptureSettings, styles, templates } from "../../stores"
    import { getScriptureTemplateId, useOldScriptureSystem } from "../drawer/bible/scripture"
    import T from "../helpers/T.svelte"
    import { canUseBackground } from "../present/backgroundTarget"
    import BackgroundTools from "../present/BackgroundTools.svelte"
    import { setToolsHidden, toolsHidden } from "../present/foldedTools"
    import { isScriptureTemplateShared } from "../present/templateBackgrounds"
    import ToolTabs from "../present/ToolTabs.svelte"
    import ScriptureTextTools from "./ScriptureTextTools.svelte"
    import { getOutputTemplate, pickDefaultTemplate, setDefaultReference, useNewTemplates } from "./scriptureTemplate"
    import VerseTools from "./VerseTools.svelte"

    // The tools for all scripture, at the top of the Bible page. It's always there, as it also picks the template for several Bibles together.

    export let tab: string

    const TABS = { verses: { name: "present.verses", icon: "scripture" }, text: { name: "edit.text", icon: "text" }, background: { name: "preview.background", icon: "image" } }

    let areaElem: HTMLElement | undefined
    function openTab(id: string) {
        // a number that is being typed is stored when its field is left
        const focused = document.activeElement as HTMLElement | null
        if (areaElem?.contains(focused)) focused?.blur()

        if (areaElem) areaElem.scrollTop = 0
        tab = id
    }

    // TEMPLATE

    setDefaultReference()

    $: templateId = [$templates, $scriptureSettings, $outputs, $styles] && getScriptureTemplateId()
    $: bibleCount = $scriptures[$drawerTabsData.scripture?.activeSubTab || ""]?.collection?.versions?.length || 1
    $: if (templateId || bibleCount) setTimeout(() => pickDefaultTemplate(bibleCount), 100)

    $: isOld = [$templates, $outputs, $styles] && !getOutputTemplate() && useOldScriptureSystem(templateId)
    $: if (isOld && templateId.includes("scripture")) useNewTemplates()

    // BACKGROUND

    $: isShared = [$templates, $scriptureSettings, $styles, $outputs] && isScriptureTemplateShared()
    $: isLocked = [$templates, $scriptureSettings] && !canUseBackground({ type: "scripture", showId: "" })
</script>

<div class="bibleTools editTools" class:folded={$toolsHidden}>
    <ToolTabs tabs={TABS} active={tab} folded={$toolsHidden} on:press={(e) => openTab(e.detail)} on:fold={(e) => setToolsHidden(e.detail)} />

    <!-- all of them are there, so it's always as high as the tallest one and the search field stays in its place -->
    <div class="area" bind:this={areaElem} inert={$toolsHidden || undefined}>
        <div class="stack">
            <div class="tab" class:isHidden={tab !== "verses"} inert={tab !== "verses" || undefined}>
                <VerseTools />
            </div>
            <div class="tab" class:isHidden={tab !== "text"} inert={tab !== "text" || undefined}>
                <ScriptureTextTools {templateId} />
            </div>
            <div class="tab" class:isHidden={tab !== "background"} inert={tab !== "background" || undefined}>
                {#if isShared}
                    <p class="shared"><T id="present.shared_template" /></p>
                {:else}
                    <BackgroundTools isScripture disabled={isLocked} />
                {/if}
            </div>
        </div>
    </div>
</div>

<style>
    .bibleTools {
        /* its small windows go over what is under it, and are not cut off by the area that scrolls */
        position: relative;
        z-index: 10;

        display: flex;
        flex-direction: column;
        /* it gives way before the verses do. 39px is the height of the tabs */
        flex: 0 100 auto;
        min-height: 84px;
        max-height: calc(40% + 39px);

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
    /* only the tabs are left, and they do not give way */
    .bibleTools.folded {
        flex-shrink: 0;
        min-height: 0;
    }
    .folded .area {
        display: none;
    }
    .bibleTools > :global(.toolTabs) {
        flex-shrink: 0;
        margin-top: 0;
        padding-top: 7px;
    }

    .area {
        flex: 0 1 auto;
        min-height: 0;
        overflow: hidden auto;
    }
    .stack {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        min-height: 128px;
    }
    .tab {
        grid-area: 1 / 1;
        display: flex;
        flex-direction: column;
        min-width: 0;
    }
    .tab.isHidden {
        visibility: hidden;
    }
    .tab > :global(.bar.editTools) {
        border-bottom: none;
    }

    .shared {
        padding: 14px;
        font-size: 0.9em;
        white-space: normal;
    }

    @media screen and (max-height: 720px) {
        .stack {
            min-height: 0;
        }
    }
</style>
