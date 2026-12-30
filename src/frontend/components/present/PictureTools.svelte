<script lang="ts">
    import { createEventDispatcher, onDestroy } from "svelte"
    import { uid } from "uid"
    import type { Item } from "../../../types/Show"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, sendMain } from "../../IPC/main"
    import { activePopup, dictionary, popupData } from "../../stores"
    import { translateText } from "../../utils/language"
    import { mediaExtensions } from "../../values/extensions"
    import { mediaBlendOptions, mediaFitOptions, mediaFitOptionsNoBlur } from "../edit/values/boxes"
    import { encodeFilePath, getMedia, mediaSize } from "../helpers/media"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import BackgroundLooks from "./BackgroundLooks.svelte"
    import ColorTools from "./ColorTools.svelte"
    import { joinLook, splitLook } from "./playingTools"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import { toolWindow } from "./ToolColor.svelte"
    import ToolRow from "./ToolRow.svelte"

    // The tools of a picture, video or camera: it only shows values and sends changes. The slot "playing" is under the first row.

    export let kind: "picture" | "video" | "camera"
    /** of the file. Empty for a camera or an empty box */
    export let path = ""
    export let name = ""
    export let fit = "contain"
    export let blend = "normal"
    export let filter = ""
    export let cropOpened = false
    export let canChange = true
    export let canCrop = true
    export let canRemove = true
    export let canCamera = true
    export let hasCrop = true
    export let hasBlend = true
    /** "Auto": the size is not chosen here */
    export let hasAuto = false
    export let disabled = false

    type Change = { key: "fit" | "blend" | "filter"; value: string }
    const dispatch = createEventDispatcher<{ input: Change; change: Change; file: string; camera: NonNullable<Item["device"]>; remove: void; crop: HTMLElement }>()
    const send = (key: Change["key"], value: string) => dispatch("change", { key, value })

    const ROW_NAMES = { picture: "drawer.picture", video: "items.video", camera: "items.camera" }

    // a camera can't be shown twice for the blurred picture behind it
    $: fits = (kind === "camera" ? mediaFitOptionsNoBlur : mediaFitOptions).map(({ value, label }) => ({ value: String(value), text: translateText(value === "blur" ? "present.blur_fill" : label, $dictionary) }))
    $: sizes = hasAuto ? [{ value: "", text: translateText("present.size_auto", $dictionary) }, ...fits] : fits
    $: parts = splitLook(filter)

    // SMALL PICTURE

    let picture = ""
    let tries = 0
    let retry: NodeJS.Timeout | null = null
    let picturePath = ""
    $: if (path !== picturePath) newPicture()
    function newPicture() {
        if (retry) clearTimeout(retry)
        retry = null
        picturePath = path
        tries = 0
        picture = ""
        if (path) loadPicture(path)
    }

    async function loadPicture(filePath: string) {
        const thumbnail = (await getMedia(filePath, mediaSize.drawerSize))?.thumbnail
        if (thumbnail && filePath === picturePath) picture = encodeFilePath(thumbnail)
    }

    // a small picture that was just made might not be there yet
    function pictureFailed() {
        if (retry || tries >= 3) return
        const failed = picture
        picture = ""
        retry = setTimeout(() => {
            retry = null
            tries++
            picture = failed
        }, 700)
    }

    // ANOTHER ONE

    let anchor: HTMLElement | undefined
    let choosing = false
    $: if (disabled || !canChange) choosing = false

    const id = `picture_${uid(5)}`
    // the answer can be late, when another item is chosen
    let askedFor = ""
    function chooseFile() {
        choosing = false
        askedFor = JSON.stringify([path, name])
        sendMain(Main.OPEN_FILE, { channel: "MEDIA", id, filter: { name: "Media", extensions: mediaExtensions }, multiple: false })
    }
    const listenerId = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id === id && data.channel === "MEDIA" && data.files?.[0] && askedFor === JSON.stringify([path, name])) dispatch("file", data.files[0])
    })

    function chooseCamera() {
        choosing = false
        const asked = JSON.stringify([path, name])
        const trigger = (device: NonNullable<Item["device"]>) => asked === JSON.stringify([path, name]) && dispatch("camera", device)
        popupData.set({ trigger })
        activePopup.set("choose_media_input")
    }

    onDestroy(() => {
        destroyMain(listenerId)
        if (retry) clearTimeout(retry)
    })
</script>

<div class="pictureTools">
    <div class="fit">
        <div class="rows">
            <ToolRow name={ROW_NAMES[kind]}>
                <div class="file">
                    <span class="thumbnail">
                        {#if picture}
                            <img src={picture} alt="" draggable="false" on:error={pictureFailed} />
                        {:else}
                            <Icon id={kind === "camera" ? "camera" : "image"} white />
                        {/if}
                    </span>
                    <span class="name" data-title={name}>{name}</span>
                    <button type="button" class="link" bind:this={anchor} disabled={disabled || !canChange} on:click={() => (canCamera ? (choosing = !choosing) : chooseFile())}><T id="present.change_picture" /></button>
                    <button type="button" class="link" disabled={disabled || !canRemove} on:click={() => dispatch("remove")}><T id="actions.remove" /></button>
                </div>

                <div class="size">
                    <SegmentedButtons label="present.size" options={sizes} active={[fit]} {disabled} on:select={(e) => send("fit", String(e.detail))} />
                </div>

                {#if hasCrop}
                    <button type="button" class="toggle" class:active={cropOpened} aria-pressed={cropOpened} disabled={disabled || !canCrop} on:click={(e) => dispatch("crop", e.currentTarget)}><T id="present.crop" /></button>
                {/if}

                {#if hasBlend}
                    <label class="blend">
                        <span><T id="media.blend" /></span>
                        <!-- the arrow keys pick another one, and don't move the item -->
                        <select value={blend} {disabled} on:change={(e) => send("blend", e.currentTarget.value)} on:keydown|stopPropagation>
                            {#each mediaBlendOptions as { value, label }}
                                <option {value}>{translateText(label, $dictionary)}</option>
                            {/each}
                        </select>
                    </label>
                {/if}

                <slot name="beside" />
            </ToolRow>

            <slot name="playing" />

            <ColorTools filter={parts.own} {disabled} on:input={(e) => dispatch("input", { key: "filter", value: joinLook(e.detail, parts.look) })} on:change={(e) => send("filter", joinLook(e.detail, parts.look))} />
        </div>

        <BackgroundLooks small {picture} active={parts.look} {disabled} on:select={(e) => send("filter", joinLook(parts.own, e.detail))} on:failed={pictureFailed} />
    </div>

    {#if choosing && anchor}
        <div class="floatWindow" use:toolWindow={{ anchor, close: () => (choosing = false) }}>
            <button type="button" on:click={chooseFile}><Icon id="image" white /><T id="present.media_file" /></button>
            <button type="button" on:click={chooseCamera}><Icon id="camera" white /><T id="items.camera" /></button>
        </div>
    {/if}
</div>

<style>
    /* the filters go under the tools when there is little width */
    .pictureTools {
        container-type: inline-size;
        /* the window is placed in it */
        position: relative;
    }
    .fit {
        display: flex;
    }
    .rows {
        flex: 1;
        min-width: 0;
    }
    @container (max-width: 1080px) {
        .fit {
            flex-direction: column;
        }
    }

    .file {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
    }
    .thumbnail {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 43px;
        height: 32px;
        overflow: hidden;
        border-radius: 3px;
        background-color: var(--primary-darkest);
    }
    .thumbnail img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .name {
        max-width: 180px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 0.9em;
    }

    .size :global(.control) {
        flex-direction: row;
        align-items: center;
        gap: 8px;
    }
    .size :global(.control .label) {
        display: block;
    }

    .blend {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .blend span {
        font-size: 0.72em;
        opacity: 0.8;
    }
    select {
        width: 140px;
        height: 32px;
        padding: 0 6px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }

    .toggle {
        min-height: 32px;
        padding: 0 12px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    .toggle:hover:not(.active, :disabled) {
        background-color: var(--hover);
    }
    .toggle.active {
        font-weight: 600;
        color: var(--secondary-text);
        background-color: var(--secondary);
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
    button:disabled,
    select:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .floatWindow {
        position: fixed;
        z-index: 20;
        display: flex;
        flex-direction: column;
        min-width: 180px;
        overflow: hidden auto;
        padding: 4px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    .floatWindow button {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 12px;

        font: inherit;
        font-size: 0.9em;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    .floatWindow button:hover {
        background-color: var(--hover);
    }
</style>
