<script lang="ts">
    import type { MediaStyle } from "../../../../types/Main"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import { activeShow, media, outLocked, outputs, playerVideos, styles } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Image from "../../drawer/media/Image.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import { cropImageToBase64, getMedia, getMediaLayerType, getMediaStyle } from "../../helpers/media"
    import { getActiveOutputs, getCurrentStyle, getResolution, setOutput } from "../../helpers/output"
    import FloatingBadge from "../../input/FloatingBadge.svelte"
    import HoverButton from "../../inputs/HoverButton.svelte"
    import { clearSlide } from "../../output/clear"
    import FileBox from "../../present/FileBox.svelte"
    import Center from "../../system/Center.svelte"
    import VideoShow from "../VideoShow.svelte"
    import WebsiteShow from "../WebsiteShow.svelte"

    export let projectShow: ProjectShowRef | null = null
    $: show = projectShow || $activeShow
    // the large preview under the tools: only "Show on screen" puts it on the screen
    $: hasTools = !projectShow && (show?.type === "image" || show?.type === "video")

    // LOAD MEDIA

    let mediaPath = ""
    let failed = false

    $: path = show?.id || ""
    $: if (path) loadMedia()
    async function loadMedia() {
        failed = false
        mediaPath = path

        if (show?.type === "player") return

        const media = await getMedia(path)
        if (!media) {
            failed = true
            return
        }

        mediaPath = media.path
    }

    $: outputId = getActiveOutputs($outputs)[0]
    $: currentOutput = $outputs[outputId] || {}
    $: currentStyle = getCurrentStyle($styles, currentOutput.style)

    $: resolution = getResolution(null, { $outputs, $styles }, false, outputId)

    let mediaStyle: MediaStyle = {}
    $: mediaData = $media[mediaPath] || {}
    $: if (show) mediaStyle = getMediaStyle(mediaData, currentStyle)

    // layer type
    $: layerType = getMediaLayerType(mediaPath, mediaStyle)
    $: isStandalone = layerType !== "background"
    $: hasOutputWithoutBackground = getActiveOutputs($outputs, true, true, true).some((id) => {
        const layers = $styles[$outputs[id]?.style || ""]?.layers
        return Array.isArray(layers) && !layers.includes("background")
    })

    // the picture as it's cut off on the screen
    let cropped = { key: "", src: "" }
    $: cropping = hasTools && show?.type === "image" && Object.values(mediaStyle.cropping || {}).some(Number) ? mediaStyle.cropping : undefined
    $: cropKey = cropping ? JSON.stringify([mediaPath, cropping]) : ""
    $: if (cropKey) crop(cropKey)
    async function crop(key: string) {
        const src = await cropImageToBase64(mediaPath, cropping)
        // it might be changed again by now
        if (key === cropKey) cropped = { key: mediaPath, src }
    }
    $: croppedSrc = cropKey && cropped.key === mediaPath ? cropped.src : ""

    $: mediaStyleString = `width: 100%;height: 100%;object-fit: ${mediaStyle.fit === "blur" ? "contain" : mediaStyle.fit || "contain"};object-position: ${mediaStyle.fit === "cover" ? mediaStyle.fitOptions?.fitPosition || "center" : "center"};filter: ${mediaStyle.filter || ""};transform: scale(${mediaStyle.flipped ? "-1" : "1"}, ${mediaStyle.flippedY ? "-1" : "1"});mix-blend-mode: ${mediaStyle.blend || "normal"};`
    $: mediaStyleBlurString = `position: absolute;filter: ${mediaStyle.filter || ""} blur(${mediaStyle.fitOptions?.blurAmount ?? 6}px) opacity(${mediaStyle.fitOptions?.blurOpacity || 0.3});object-fit: cover;width: 100%;height: 100%;transform: scale(${mediaStyle.flipped ? "-1" : "1"}, ${mediaStyle.flippedY ? "-1" : "1"});`
</script>

{#if show}
    <!-- WIP indicate that this does not loop when played! -->
    <div style="display: flex;flex-direction: column;height: {projectShow ? '250px' : '100%'};{hasTools ? 'padding: 12px 14px;' : ''}" data-title={failed ? translateText(`error.media: ${mediaPath}`) : ""}>
        {#if failed}
            <Center>
                <Icon size={4} id="close" style="color: var(--disconnected);" white />
            </Center>
        {:else if show.type === "player" && $playerVideos[show.id]?.type === "website"}
            {#key show.id}
                <WebsiteShow id={show.id} />
            {/key}
        {:else if show.type === "video" || show.type === "player"}
            <VideoShow {mediaPath} {show} {mediaStyle} {hasTools} />
        {:else}
            <div id={mediaPath} class="media context #media_preview" style="flex: 1;overflow: hidden;position: relative;">
                {#if isStandalone && hasOutputWithoutBackground}
                    <FloatingBadge icon="type_foreground" title="preview.standalone" />
                {/if}

                <HoverButton
                    icon="play"
                    size={10}
                    hide={hasTools}
                    on:click={() => {
                        if (hasTools || $outLocked) return

                        if (isStandalone) clearSlide(true)

                        setOutput("background", { path: mediaPath, type: "image", ...mediaStyle, fit: mediaData.fit || "", isStandalone })
                    }}
                >
                    <FileBox path={mediaPath} {mediaStyle} box={(hasTools && isStandalone && mediaStyle.box) || ""} resolution={hasTools ? resolution : null}>
                        {#if croppedSrc}
                            {#if mediaStyle.fit === "blur"}
                                <img style={mediaStyleBlurString} src={croppedSrc} alt="" draggable="false" />
                            {/if}
                            <img style="position: absolute;top: 0;left: 0;{mediaStyleString}" src={croppedSrc} alt={show.name || ""} draggable="false" />
                        {:else}
                            {#if mediaStyle.fit === "blur"}
                                <Image style={mediaStyleBlurString} src={mediaPath} alt="" />
                            {/if}
                            <Image style={mediaStyleString} src={mediaPath} alt={show.name || ""} />
                        {/if}
                    </FileBox>
                </HoverButton>
            </div>
        {/if}
    </div>
{/if}
