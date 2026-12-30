<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { MediaStyle } from "../../../types/Main"
    import type { Resolution } from "../../../types/Settings"
    import { cropImageToBase64, encodeFilePath } from "../helpers/media"
    import { getBackdropCSS, getFrameCSS, getPictureCSS } from "../present/backgroundStyle"
    import { getFileSize } from "./fileSize"

    export let path: string
    export let mediaStyle: MediaStyle = {}

    let dispatch = createEventDispatcher()
    function loaded() {
        dispatch("loaded", true)
    }

    // only known when it is needed
    let fileSize: Resolution | null | undefined = undefined
    let sizeKey = ""
    $: if (mediaStyle.fit === "original") loadFileSize(path)
    async function loadFileSize(filePath: string) {
        // not again for each step of a slider
        if (filePath === sizeKey) return
        sizeKey = filePath
        fileSize = undefined
        const size = await getFileSize(filePath, false)
        if (filePath === sizeKey) fileSize = size
    }

    let croppedImage = ""
    $: croppingActive = mediaStyle.cropping?.bottom || mediaStyle.cropping?.left || mediaStyle.cropping?.top || mediaStyle.cropping?.right
    $: if (croppingActive) cropImage()
    async function cropImage() {
        croppedImage = await cropImageToBase64(path, mediaStyle.cropping)
    }
</script>

<div class="frame" class:styled={mediaStyle.backgroundStyle} style={getFrameCSS(mediaStyle)}>
    {#if mediaStyle.fit === "blur"}
        <img class="media" style={getBackdropCSS(mediaStyle)} src={croppingActive ? croppedImage : encodeFilePath(path)} alt="" draggable="false" />
    {/if}
    <img class="media" style={getPictureCSS(mediaStyle, fileSize)} src={croppingActive ? croppedImage : encodeFilePath(path)} alt="" draggable="false" on:error on:load={loaded} />
</div>

<style>
    /* always there, so the picture is not loaded again when it gets a style */
    .frame {
        display: contents;
    }
    .frame.styled {
        display: block;
        position: absolute;
        inset: 0;
    }

    /* hide alt text */
    img {
        text-indent: 100%;
        white-space: nowrap;
        overflow: hidden;

        position: absolute;
        top: 0;
        left: 0;
    }
</style>
