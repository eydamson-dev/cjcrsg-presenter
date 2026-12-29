<script lang="ts">
    import type { Template } from "../../../../types/Show"
    import { activeEdit, outputs, overlays, styles } from "../../../stores"
    import Editbox from "../../edit/editbox/Editbox.svelte"
    import { getMedia, mediaSize } from "../../helpers/media"
    import { getResolution } from "../../helpers/output"
    import Textbox from "../../slide/Textbox.svelte"
    import Zoomed from "../../slide/Zoomed.svelte"
    import { getTemplateBackground } from "../../helpers/templateBackground"
    import { getStyleResolution } from "../../slide/getStyleResolution"
    import Snaplines from "../../system/Snaplines.svelte"
    import MediaLoader from "../media/MediaLoader.svelte"
    import TemplateBackgroundIcon from "./TemplateBackgroundIcon.svelte"

    export let templateId: string
    export let template: Template

    export let width = 0
    export let height = 0
    export let zoom = 1
    export let ratio = 1
    export let preview = false

    export let edit = false
    let lines: [string, number][] = []
    let mouse: any = null
    export let newStyles: { [key: string]: string | number } = {}
    $: active = $activeEdit.items

    // $: currentOutput = getFirstActiveOutput($outputs)
    // $: transparentOutput = !!currentOutput?.transparent
    // $: currentStyle = $styles[currentOutput?.style || ""] || {}

    // RESOLUTION
    // template?.settings?.resolution
    $: resolution = getResolution(null, { $outputs, $styles })

    // LOAD BACKGROUND

    let mediaPath = ""
    let thumbnailPath = ""

    $: background = getTemplateBackground(template?.settings)
    // only a picture or video has no type
    $: bgPath = background && !background.type ? background.path || "" : ""
    $: if (bgPath) loadBackground()
    async function loadBackground() {
        const path = bgPath
        // the small picture might not be made yet, so nothing is shown before it is there
        const media = await getMedia(path, mediaSize.slideSize)
        if (path !== bgPath) return

        mediaPath = media?.path || path
        thumbnailPath = media?.thumbnail || path
    }

    // OVERLAY
    $: overlayId = template.settings?.overlayId || ""
    $: overlay = $overlays[overlayId] || null

    // $: styleTemplate = getStyleTemplate(null, currentStyle)
    // || styleTemplate.settings?.backgroundColor

    // let backgroundColor: string = ""
    // $: if (!edit && !template.items?.length) backgroundColor = template.color || "transparent"
    // else backgroundColor = template.settings?.backgroundColor || currentStyle.background || "black"

    $: checkered = (!preview || template.items?.length > 0) && !template.settings?.backgroundColor && !background

    $: mode = template?.settings?.mode || "default"
</script>

<!-- background={transparentOutput && template.items?.length ? "transparent" : backgroundColor}
checkered={template.items?.length > 0 && transparentOutput} -->
<Zoomed background={!preview || template.items?.length ? template.settings?.backgroundColor || (preview ? "var(--primary);" : "transparent") : template.color || "var(--primary);"} {checkered} border={!preview && checkered} {resolution} style={width && height ? getStyleResolution(resolution, width, height, "fit", { zoom }) : ""} bind:ratio hideOverflow={!edit} center={edit}>
    <!-- background -->
    <!-- WIP !altKeyPressed &&  -->
    {#if background?.type}
        <div class="background" style="zoom: {1 / ratio};opacity: 0.5;height: 100%;width: 100%;">
            <TemplateBackgroundIcon {background} size={4} />
        </div>
    {:else if bgPath && thumbnailPath}
        <div class="background" style="zoom: {1 / ratio};opacity: 0.5;height: 100%;width: 100%;">
            <MediaLoader path={mediaPath} {thumbnailPath} />
        </div>
    {/if}

    <!-- slide content -->
    {#if edit && mode !== "text"}
        <Snaplines bind:lines bind:newStyles bind:mouse {ratio} {active} />
        {#each template.items || [] as item, index}
            <Editbox ref={{ type: "template", id: templateId }} {item} {index} {ratio} bind:mouse />
        {/each}
    {:else}
        {#each template.items || [] as item}
            <Textbox backdropFilter={template["backdrop-filter"] || ""} {item} ref={{ type: "template", id: templateId }} dynamicValues={false} isTemplatePreview />
        {/each}
    {/if}

    <!-- overlay -->
    <!-- WIP !altKeyPressed &&  -->
    {#if overlay?.items}
        <div style={edit ? "opacity: 0.5;pointer-events: none;" : ""}>
            {#each overlay.items as item}
                <Textbox {item} ref={{ type: "overlay", id: overlayId }} preview miniPreview />
            {/each}
        </div>
    {/if}
</Zoomed>
