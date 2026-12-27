<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import Icon from "../../helpers/Icon.svelte"
    import Card from "../Card.svelte"
    import { encodeFilePath } from "../../helpers/media"

    export let name: string
    export let path: string
    export let mode: "grid" | "list"
    export let previewPaths: string[] = []
    export let folderFilesCount: { folder: number; audio: number; video: number; image: number } = { folder: 0, audio: 0, video: 0, image: 0 }

    const dispatch = createEventDispatcher()
    function openFolder() {
        dispatch("open", path)
    }

    // the small pictures are made a few at a time, so they might not be ready yet: try again, less and less often
    const MAX_TRIES = 20
    const tries = new WeakMap<HTMLImageElement, number>()
    function retryImg(e: Event, imgPath: string) {
        const img = e.target as HTMLImageElement
        const count = (tries.get(img) || 0) + 1
        tries.set(img, count)

        if (count > MAX_TRIES) {
            img.style.display = "none"
            return
        }

        // not "display", because hidden pictures are not loaded
        img.style.visibility = "hidden"
        setTimeout(() => {
            if (img.isConnected) img.src = `${encodeFilePath(imgPath)}?retry=${count}`
        }, count * 1000)
    }
    const showImg = (e: Event) => ((e.target as HTMLImageElement).style.visibility = "")
</script>

<Card resolution={{ width: 16, height: 9 }} on:click={openFolder} width={100} title={name} label={name} count={folderFilesCount.folder + folderFilesCount.video + folderFilesCount.image} icon={mode === "grid" ? "folder" : null} color={mode === "grid" ? "var(--secondary);" : ""} {mode}>
    <div class="flex" style="width: 100%;height: 100%;">
        <div class="grid">
            {#key path}
                {#if mode === "grid" && previewPaths.length}
                    <div class="images">
                        {#each previewPaths.slice(0, 4) as path}
                            <img loading="lazy" src={encodeFilePath(path)} on:load={showImg} on:error={(e) => retryImg(e, path)} />
                        {/each}
                    </div>
                {/if}

                <Icon size={mode === "list" ? 2 : 3} id="folder" white={mode === "list"} />
            {/key}
        </div>
    </div>
</Card>

<style>
    .grid {
        display: flex;
        justify-content: center;
        align-items: center;
        flex-wrap: wrap;
        /* overflow: hidden; */
        height: 100%;
    }
    .grid :global(.observer) {
        width: 50%;
    }
    .grid :global(svg) {
        height: 100%;
        z-index: 1;
    }

    .images {
        position: absolute;
        /* width: 100%;
        height: 100%; */
        width: 70%;
        height: 70%;

        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 3px;

        filter: saturate(0.4) opacity(0.5);
    }
    .images img {
        width: calc(50% - 3px);
        max-height: 35px;

        object-fit: cover;
        border-radius: 3px;

        /* hide alt text */
        color: transparent;
    }
</style>
