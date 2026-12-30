<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { ItemType } from "../../../types/Show"
    import { type CameraData, cameraManager } from "../../media/cameraManager"
    import { slideItems, type AddItem } from "../edit/values/items"
    import { sortByName } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { toolWindow } from "./ToolColor.svelte"

    // Everything that can be added to a slide, and has no button of its own

    export let disabled = false

    const dispatch = createEventDispatcher<{ add: { type: ItemType; options?: object }; icon: void }>()

    // "media" is Add picture, and the camera is its other kind
    const OWN_BUTTONS = ["text", "media", "timer"]
    const FIRST = ["clock", "qr_code", "web", "camera", "icon", "chart", "table"]

    const all: AddItem[] = slideItems.flatMap((group) => group.items.flatMap((item) => item.children || [item]))
    const camera = { id: "camera", icon: "camera", label: "items.camera" }
    const first = FIRST.map((id) => (id === "camera" ? camera : all.find((item) => item.id === id))).filter(Boolean) as { id: string; icon: string; label: string }[]
    const more = all.filter((item) => !OWN_BUTTONS.includes(item.id) && !FIRST.includes(item.id))

    const label = (item: { id: string; label: string }) => (item.id === "qr_code" ? "present.qr_code" : item.label)

    let anchor: HTMLElement
    let opened = false
    let page: "first" | "more" | "cameras" = "first"
    let cameras: CameraData[] | null = null
    $: if (disabled) opened = false

    function toggle() {
        opened = !opened
        page = "first"
    }

    function press(id: string) {
        if (id === "camera") {
            showCameras()
            return
        }

        opened = false
        if (id === "icon") dispatch("icon")
        else dispatch("add", { type: id as ItemType })
    }

    async function showCameras() {
        page = "cameras"
        cameras = null
        cameras = sortByName(await cameraManager.getCamerasList())
    }

    function pickCamera({ id, name, group }: CameraData) {
        opened = false
        cameraManager.clearBadCamera(id)
        dispatch("add", { type: "media", options: { mediaType: "input", device: { id, name, group, type: "camera" } } })
    }
</script>

<div class="addOther" bind:this={anchor}>
    <MaterialButton variant="outlined" icon="add" style="padding: 7px 12px;" {disabled} on:click={toggle}><T id="present.add_other" /></MaterialButton>
</div>

{#if opened}
    <div class="otherWindow" use:toolWindow={{ anchor, close: () => (opened = false) }}>
        {#if page !== "first"}
            <button type="button" class="back" on:click={() => (page = "first")}><Icon id="back" white /><T id="present.back" /></button>
        {/if}

        {#if page === "cameras"}
            {#if cameras?.length}
                {#each cameras as cam}
                    <button type="button" class="camera" data-title={cam.name} on:click={() => pickCamera(cam)}><Icon id="camera" /><span>{cam.name}</span></button>
                {/each}
            {:else if cameras}
                <p class="none"><T id="empty.general" /></p>
            {/if}
        {:else}
            {#each page === "more" ? more : first as item}
                <button type="button" class="tile" on:click={() => press(item.id)}>
                    <Icon id={item.icon} size={1.7} />
                    <span><T id={label(item)} /></span>
                </button>
            {/each}
            {#if page === "first"}
                <button type="button" class="tile" on:click={() => (page = "more")}>
                    <Icon id="more" size={1.7} />
                    <span><T id="main.more" /></span>
                </button>
            {/if}
        {/if}
    </div>
{/if}

<style>
    .addOther {
        display: flex;
    }

    .otherWindow {
        position: fixed;
        z-index: 20;
        display: grid;
        grid-template-columns: repeat(4, 104px);
        gap: 8px;
        overflow: hidden auto;
        padding: 14px;

        background-color: var(--primary);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }

    .tile,
    .camera,
    .back {
        display: flex;
        align-items: center;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    .tile,
    .camera {
        background-color: var(--primary-darker);
    }
    .tile:hover,
    .camera:hover,
    .back:hover {
        background-color: var(--hover);
    }

    .tile {
        flex-direction: column;
        justify-content: center;
        gap: 10px;
        height: 84px;
    }

    .camera,
    .back,
    .none {
        grid-column: 1 / -1;
        gap: 10px;
        padding: 8px 10px;
    }
    .back {
        justify-self: start;
        background: none;
    }
    .camera span {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
</style>
