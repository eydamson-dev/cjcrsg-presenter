<script lang="ts">
    import type { MediaStyle } from "../../../types/Main"
    import type { Resolution } from "../../../types/Settings"
    import { getExtension, getMediaType } from "../helpers/media"
    import { getFileSize } from "../media/fileSize"
    import { getBoxCSS, getCroppedSize, isContained, type BoxCSS } from "./fileBox"

    // Draws the box around a picture or video, on the screen and in its preview.

    export let path: string
    export let mediaStyle: MediaStyle
    /** empty when it's not shown by itself */
    export let box = ""
    /** in a preview: the shape of the screen, which is drawn in the middle of the space there is */
    export let resolution: Resolution | null = null

    $: isVideo = getMediaType(getExtension(path)) === "video"

    // only known when it is needed. Null if it can't be read
    let fileSize: Resolution | null | undefined = undefined
    let sizePath = ""
    $: needsSize = !!box && isContained(mediaStyle.fit)
    $: if (needsSize) loadSize(path, isVideo)
    async function loadSize(filePath: string, video: boolean) {
        // not again for each step of a slider
        if (filePath === sizePath) return
        sizePath = filePath
        fileSize = undefined
        const size = await getFileSize(filePath, video)
        if (filePath === sizePath) fileSize = size
    }

    let css: BoxCSS | null = null
    let isDrawn = false
    $: draw(box, mediaStyle, needsSize ? fileSize : null)
    function draw(style: string, { fit, cropping }: MediaStyle, size: Resolution | null | undefined) {
        if (size === undefined) {
            // what is on the screen already stays as it is until the size is known
            if (!isDrawn) css = { screen: "", box: "", frame: "visibility: hidden;" }
            return
        }
        isDrawn = true
        css = getBoxCSS(style, fit, getCroppedSize(size, isVideo ? undefined : cropping))
    }

    $: ratio = resolution ? resolution.width / resolution.height : 0
    $: previewSize = ratio ? `width: min(100cqw, ${100 * ratio}cqh);height: min(100cqh, ${100 / ratio}cqw);` : ""
</script>

<!-- the elements are always there, so a video does not start again when it gets a box -->
<div class="around" class:space={ratio}>
    <div class="around" class:screen={css?.screen || ratio} class:preview={ratio} style="{css?.screen || ''}{previewSize}">
        <div class="around" class:styled={css?.box} style={css?.box || ""}>
            <div class="around" class:styled={css?.box} style={css?.frame || ""}>
                <slot />
            </div>
        </div>
    </div>
</div>

<style>
    .around {
        display: contents;
    }
    .around.styled {
        display: block;
    }

    .around.space,
    .around.screen {
        display: block;
        position: absolute;
        inset: 0;
    }
    .around.space {
        container-type: size;
    }
    .around.preview {
        margin: auto;
        overflow: hidden;
        background-color: black;
    }
</style>
