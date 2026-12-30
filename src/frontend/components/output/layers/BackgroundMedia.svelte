<script lang="ts">
    import type { MediaStyle } from "../../../../types/Main"
    import type { Styles } from "../../../../types/Settings"
    import type { OutBackground, Transition } from "../../../../types/Show"
    import { outputs, playerVideos, special } from "../../../stores"
    import BmdStream from "../../drawer/live/BMDStream.svelte"
    import NdiStream from "../../drawer/live/NDIStream.svelte"
    import OmtStream from "../../drawer/live/OMTStream.svelte"
    import VdoNinjaStream from "../../drawer/live/VDONinjaStream.svelte"
    import { getMediaStyle } from "../../helpers/media"
    import { changeStyle, getElementCSS, getFrameCSS, layBackgroundStyle } from "../../present/backgroundStyle"
    import FileBox from "../../present/FileBox.svelte"
    import { shownMedia } from "../../present/heldEdits"
    import Player from "../../system/Player.svelte"
    import Camera from "../Camera.svelte"
    import OutputTransition from "../transitions/OutputTransition.svelte"
    import WebsiteMirror from "../WebsiteMirror.svelte"
    import Window from "../Window.svelte"
    import Media from "./Media.svelte"
    import { mediaLayersEnabled } from "./mediaLayers"

    export let outputId = ""

    export let data: OutBackground
    export let transition: Transition
    export let fadingOut = false
    export let currentStyle: Styles | null = null
    export let animationStyle = ""
    export let mirror = false

    $: id = data.path || data.id || ""

    let type = "media"
    $: type = data.type || "media"
    $: if (type === "video" || type === "image") type = "media"

    // the worker can composite it only when the page changes nothing but its opacity
    $: fadeOnly = [transition?.in?.type || transition?.type, transition?.out?.type || transition?.type].every((t) => !t || t === "fade" || t === "none")
    $: ownStyle = changeStyle(data.style)
    $: layerable = $mediaLayersEnabled && !ownStyle && !mirror && !!outputId && fadeOnly && !animationStyle && !$outputs[outputId]?.transparent

    // from a slide, scripture or template, and not played by itself
    $: isBehindSlide = data.type === "player" && data.isStandalone === false

    // the copy in the song or template is used when it is removed from the Media tab
    $: video = $playerVideos[id] || data.data

    let mediaStyle: MediaStyle = {}
    $: if (data && currentStyle) mediaStyle = getMediaStyle($shownMedia[id], currentStyle) // { ...$shownMedia[id], ...data }

    // not behind the words of a song
    $: box = (data.isStandalone && mediaStyle.box) || ""

    // everything that is not a file gets its style from the elements around it
    $: elementCSS = getElementCSS(data.style)
    $: frameCSS = elementCSS ? getFrameCSS({ backgroundStyle: ownStyle }) : ""
</script>

<OutputTransition {transition} inTransition={transition.in} outTransition={transition.out} on:outrostart={() => (fadingOut = true)}>
    {#if type === "media"}
        <!-- on:ended={videoEnded} -->
        <FileBox path={id} {mediaStyle} {box}>
            <Media {outputId} path={id} {data} {animationStyle} {mirror} mediaStyle={{ ...layBackgroundStyle(mediaStyle, data.style), box }} {fadingOut} {layerable} on:loaded />
        </FileBox>
    {:else}
        <div class="around" class:styled={elementCSS} style={frameCSS}>
            <div class="around" class:styled={elementCSS} style={elementCSS}>
                {#if type === "screen"}
                    <Window {id} class="media" style="width: 100%;height: 100%;" on:loaded />
                {:else if type === "ndi"}
                    {#key id}
                        <NdiStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded />
                    {/key}
                {:else if type === "omt"}
                    {#key id}
                        <OmtStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded />
                    {/key}
                {:else if type === "blackmagic"}
                    <BmdStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded />
                {:else if type === "vdo"}
                    {#key id}
                        <VdoNinjaStream screen={{ id, name: "" }} background outputBackground {outputId} on:loaded />
                    {/key}
                {:else if type === "camera"}
                    <Camera {id} groupId={data.cameraGroup || ""} class="media" style="width: 100%;height: 100%;" on:loaded />
                {:else if type === "player" && video?.type === "website"}
                    {#key id}
                        <WebsiteMirror {id} url={video?.id || ""} fit={mediaStyle.fit} on:loaded />
                    {/key}
                {:else if type === "player"}
                    <!-- prevent showing controls in output -->
                    {#if $special.hideCursor || isBehindSlide || video?.type !== "youtube"}<div class="overlay" />{/if}
                    <!-- on:ended={videoEnded} -->
                    <Player {outputId} {id} source={data.data} {mirror} background={isBehindSlide} loop={data.loop === true} muted={data.muted !== false} on:loaded />
                {/if}
            </div>
        </div>
    {/if}
</OutputTransition>

<style>
    /* div :global(.media) {
        max-width: 100%;
        max-height: 100%;
    } */

    /* always there, so a video or camera does not start again when it gets a style */
    .around {
        display: contents;
    }
    .around.styled {
        display: block;
        position: absolute;
        inset: 0;
    }

    .overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: transparent;
        z-index: 1;
    }
</style>
