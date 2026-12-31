<script lang="ts">
    import { activeDropId, selected } from "../../stores"
    import { mediaExtensions } from "../../values/extensions"
    import { type DropAreas, ondrop, validateDrop } from "../helpers/drop"
    import { deselect } from "../helpers/select"
    import T from "../helpers/T.svelte"

    export let id: DropAreas
    export let selectChildren = false
    export let hoverTimeout = 500
    export let file = false
    // with a title, a dashed box with these words is shown over the content (only used by the editors)
    export let title = ""
    export let subtitle = ""
    export let boxStyle = ""
    // the box is only over the element under the mouse that matches this, and not over all of the content
    export let boxOver = ""
    export let disabled = false
    let active = false
    let hover = false

    $: active = !disabled && validateDrop(id, $selected.id)

    // THE BOX

    // a card that is dragged, something else from this page (such as selected words), or a file from the computer
    let cardDrag = false
    let otherDrag = false
    let fileDrag = false
    let place = ""
    $: showBox = !!title && ((cardDrag && active) || fileDrag) && (!boxOver || !!place)

    function startDrag(e: DragEvent) {
        cardDrag = e.target instanceof Element && !!e.target.closest(".selectElem")
        otherDrag = !cardDrag
        hover = active
    }

    function overFile(e: DragEvent) {
        if (file && e.dataTransfer?.items[0]?.kind === "file") fileOver = true
        // a drag from another program starts no "dragstart" here
        if (title && !disabled && !cardDrag && !otherDrag && e.dataTransfer?.types.includes("Files")) fileDrag = validateDrop(id, "files")
    }

    function findPlace(e: DragEvent) {
        if (!boxOver) return

        const area = e.currentTarget as Element
        const elem = e.target instanceof Element ? e.target.closest(boxOver) : null
        if (!elem || !area.contains(elem)) {
            place = ""
            return
        }

        // only the part that can be seen, as more would make the area scroll
        const outer = area.getBoundingClientRect()
        const inner = elem.getBoundingClientRect()
        const top = Math.max(inner.top, outer.top)
        const left = Math.max(inner.left, outer.left)
        const height = Math.min(inner.bottom, outer.bottom) - top
        const width = Math.min(inner.right, outer.right) - left
        place = `inset: auto;top: ${top - outer.top}px;left: ${left - outer.left}px;width: ${width}px;height: ${height}px;`
    }

    function leftBox(e: DragEvent) {
        if ((e.currentTarget as Element).contains(e.relatedTarget as Node | null)) return
        fileDrag = false
        place = ""
        endFileOver()
    }

    function drop(e: DragEvent) {
        // words that are dragged inside of a text field stay a normal text drag
        if (title && (otherDrag || (!cardDrag && !getFiles(e).length && !getUrls(e).length))) return

        e.preventDefault()
        resetDrag()
        hover = false
        // after the drop has found its row, as this removes what it was dropped on
        if (disabled) endFileOver()
        else dropEvent(e).finally(endFileOver)
    }

    function resetDrag() {
        cardDrag = false
        otherDrag = false
        fileDrag = false
        place = ""
    }

    let count = 0
    function enter() {
        if (!active || !selectChildren) return

        count++
        setTimeout(() => {
            if (count > 0) hover = false
        }, hoverTimeout)
    }

    function leave() {
        if (!active || !selectChildren) return

        count = Math.max(0, count - 1)
        setTimeout(() => {
            if (count === 0) hover = true
        }, 10)
    }

    async function dropEvent(e: any) {
        const files = getFiles(e)
        if (files.length) {
            const webMediaFiles = files.filter((file) => isWebMediaFile(file))
            if (webMediaFiles.length) {
                // convert web media files to base64
                const mediaData = await Promise.all(webMediaFiles.map((file) => fileToBase64(file)))
                selected.set({ id: "media", data: mediaData })
                ondrop(e, id)
                return
            }

            // Regular local files
            selected.set({ id: "files", data: files })
            ondrop(e, id)
            return
        }

        const urls = getUrls(e)
        if (urls.length) {
            const mediaUrls = urls.filter((u) => isMediaUrl(u))
            if (mediaUrls.length) {
                const mediaData = mediaUrls.map((u) => ({ name: getNameFromUrl(u), path: u }))
                selected.set({ id: "media", data: mediaData })
                ondrop(e, id)
                return
            }

            selected.set({ id: "urls", data: urls })
            ondrop(e, id)
            return
        }

        hover = false
        console.log($selected.id, "=>", id)

        if (validateDrop(id, $selected.id, true)) ondrop(e, id)
    }

    function getFiles(e: any): any[] {
        let files: any[] = []

        // DataTransferItemList interface
        if (e.dataTransfer.items) {
            for (let i = 0; i < e.dataTransfer.items.length; i++) {
                // If dropped items aren't files, reject them
                if (e.dataTransfer.items[i].kind === "file") {
                    files.push(e.dataTransfer.items[i].getAsFile())
                }
            }

            return files
        }

        // DataTransfer interface
        for (let i = 0; i < e.dataTransfer.files.length; i++) {
            files.push(e.dataTransfer.files[i])
        }

        return files
    }

    function getUrls(e: any): string[] {
        let urls: string[] = []

        // try to get any URL data
        const urlData = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain")
        if (!urlData) return []

        const lines = urlData.split("\n")
        for (const line of lines) {
            const trimmed = line.trim()
            if (trimmed && !trimmed.startsWith("#") && isValidUrl(trimmed)) urls.push(trimmed)
        }

        return urls
    }

    function isValidUrl(string: string): boolean {
        try {
            const url = new URL(string)
            return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "file:"
        } catch {
            return false
        }
    }

    function isMediaUrl(string: string): boolean {
        try {
            const url = new URL(string)
            const pathname = url.pathname || ""
            const m = pathname.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)
            if (!m) return false
            const ext = m[1].toLowerCase()
            return mediaExtensions.includes(ext)
        } catch {
            return false
        }
    }

    function getNameFromUrl(string: string): string {
        try {
            const url = new URL(string)
            const parts = url.pathname.split("/")
            const name = parts.pop() || string
            return decodeURIComponent(name)
        } catch {
            return string
        }
    }

    function isWebMediaFile(file: File): boolean {
        const isMediaFile = file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/")
        if (!isMediaFile) return false

        // check if media is a local file
        let localPath = ""
        try {
            localPath = (file as any).path || window.api.showFilePath?.(file) || ""
        } catch {}

        return !localPath
    }

    async function fileToBase64(file: File): Promise<{ name: string; path: string }> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => {
                const result = reader.result as string
                resolve({ name: file.name, path: result })
            }
            reader.onerror = reject
            reader.readAsDataURL(file)
        })
    }

    let fileOver = false

    // the lines between the rows lie over them, and would take the next click
    function endFileOver() {
        if (!fileOver) return
        fileOver = false
        activeDropId.set("")
    }

    function endDrag() {
        deselect()
        resetDrag()
        hover = false
        // fileOver = false
    }

    // TOUCH SCREEN

    // a tap must not use what is only selected, where the box explains what a drag does
    function onTouchStart() {
        if (title) return
        hover = true
    }

    function onTouchEnd(e: TouchEvent) {
        if (hover && active) {
            // simulate a drop event
            ondrop(e, id)
        }
        hover = false
    }
</script>

<svelte:window
    on:click={() => {
        hover = false
        resetDrag()
    }}
    on:dragend={endDrag}
    on:dragstart={startDrag}
/>

<div class="droparea" class:hover={hover && !title} on:drop={drop} on:dragover|preventDefault={overFile} on:dragover={findPlace} on:dragenter={enter} on:dragleave={leave} on:dragleave={leftBox} on:touchstart={onTouchStart} on:touchend={onTouchEnd}>
    <span class="ParentBlock">
        <slot {fileOver} />
    </span>

    {#if showBox}
        <div class="boxArea" class:small={!!boxOver} style={place}>
            <div class="box" style={boxStyle || "width: 100%;height: 100%;"}>
                <b><T id={title} /></b>
                <span><T id={subtitle} /></span>
            </div>
        </div>
    {/if}
</div>
{#if hover && !title}
    <span class="text">
        <T id="main.drop" />
    </span>
{/if}

<style>
    .droparea {
        flex: 1;
        height: 100%;
        width: 100%;
        align-self: flex-start;
        transition: 0.3s opacity;
        position: relative;
        overflow: auto;
    }
    .droparea.hover {
        opacity: 0.3;
        background-color: rgb(0 0 0 / 0.4);
    }
    .droparea.hover span {
        pointer-events: none;
    }

    .boxArea {
        position: absolute;
        inset: 0;
        z-index: 20;

        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        pointer-events: none;
    }
    .box {
        max-width: 100%;
        max-height: 100%;
        /* the words need room, also over a small slide */
        min-width: min(100%, 340px);

        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 4px 10px;

        text-align: center;
        color: var(--text);
        background-color: color-mix(in srgb, var(--primary-darkest) 80%, transparent);
        border: 3px dashed var(--secondary);
        border-radius: 8px;
    }
    .box b {
        font-size: 1.3em;
        white-space: normal;
    }
    /* the words get smaller with the slide */
    .boxArea.small {
        container-type: inline-size;
    }
    .small .box {
        gap: 2px;
        padding: 2px 4px;
        font-size: clamp(0.65em, 7cqw, 1em);
        line-height: 1.15;
    }
    .small .box b {
        font-size: 1.1em;
    }

    .text {
        pointer-events: none;
        height: 100%;
        width: 100%;
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        align-items: center;
        justify-content: center;

        /* Starting a drop area with many slides in e.g. overlays/templates drawer is very laggy when the content is
        smaller than the "Drop here" text (or invisible), because that creates a custom scrollbar. Here is the fix! */
        overflow: hidden;
    }
</style>
