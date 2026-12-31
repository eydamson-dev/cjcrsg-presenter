<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import type { ShowRef } from "../../../../types/Projects"
    import { requestMain } from "../../../IPC/main"
    import { activeProject, dictionary, os, outLocked, outputs, presentationApps, projects } from "../../../stores"
    import { encodeFilePath } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Window from "../../output/Window.svelte"
    import Center from "../../system/Center.svelte"
    import { goToSlide, openingPowerPoint, powerPointSlides, readPowerPoint, startPowerPoint } from "./playPowerPoint"
    import PowerPointNotes from "./PowerPointNotes.svelte"
    import { getBarWords, getLivePowerPoint, getNextIndex, getPowerPointName, getSlideWords } from "./viewPowerPoint"

    export let show: ShowRef & { index?: number }

    onMount(() => {
        requestMain(Main.SLIDESHOW_GET_APPS, undefined, (a) => presentationApps.set(a || []))
    })

    // also when the same item is opened again, as the file can have been changed
    $: read(show)
    function read(item: ShowRef) {
        readPowerPoint(item.id)
    }

    $: path = show.id
    $: name = getPowerPointName(show, $projects[$activeProject || ""]?.shows)

    $: file = $powerPointSlides[path]
    $: slides = file?.slides || []
    $: live = getLivePowerPoint($outputs, path)
    $: opening = $openingPowerPoint?.id === path

    $: index = live?.page ?? -1
    $: total = live?.pages || slides.length
    $: current = slides[index]
    $: nextIndex = getNextIndex(slides, index)
    $: next = slides[nextIndex]

    $: currentPicture = current?.picture || live?.powerPoint?.picture || ""
    // before it starts, the notes are of the first slide
    $: notes = (live ? (current?.notes ?? live.powerPoint?.notes) : next?.notes) || ""

    $: barWords = live && $dictionary ? getBarWords(index + 1, total, live.powerPoint?.effectsLeft || 0) : ""
    $: nextWords = next && $dictionary ? getSlideWords(nextIndex + 1, total) : ""

    // the picture of the window of PowerPoint. The exported one is under it until it is there
    $: windowId = live?.screen?.id || ""
    let capturedId = ""
    $: if (!windowId) capturedId = ""

    function start() {
        startPowerPoint({ id: path, name })
    }
</script>

<div class="view">
    <div class="top">
        <span class="kind">PowerPoint</span>
        <p class="name" data-title={name}>{name}</p>
        {#if live}
            <MaterialButton variant="outlined" icon="refresh" style="padding: 4px 10px;" disabled={$outLocked} on:click={() => goToSlide(1)}>
                <T id="presentation_control.start_again" />
            </MaterialButton>
        {/if}
    </div>

    {#if $presentationApps === null}
        <Center faded><T id="remote.loading" /></Center>
    {:else if !$presentationApps.length}
        <Center>
            <T id="presentation_control.unsupported" />
            {$os.platform || "this OS"}.
            <br />
            <T id="presentation_control.unsupported_tip" />
        </Center>
    {:else if !live && file?.error}
        <Center>
            <p class="message"><T id="presentation_control.{file.error}" /></p>
            <p class="path">{path}</p>
        </Center>
    {:else if !live && !slides.length}
        <Center faded><T id="presentation_control.opening_powerpoint" /></Center>
    {:else}
        <div class="body">
            <div class="content">
                <div class="slides">
                    <div class="box current" class:isLive={!!live}>
                        <div class="label">
                            <b><T id={live ? "present.on_screen_now" : "present.nothing_on_screen"} /></b>
                            <span>{barWords}</span>
                        </div>
                        <div class="picture">
                            {#if live}
                                {#if currentPicture && (!windowId || capturedId !== windowId)}
                                    <img src={encodeFilePath(currentPicture)} alt="" draggable="false" />
                                {/if}
                                {#if windowId}
                                    <Window id={windowId} class="media" style="pointer-events: none;" on:loaded={() => (capturedId = windowId)} />
                                {/if}
                            {:else if opening}
                                <p class="opening"><T id="presentation_control.opening_powerpoint" /></p>
                            {:else}
                                <MaterialButton variant="contained" icon="play" style="padding: 10px 28px;font-size: 1.15em;font-weight: bold;" disabled={$outLocked} on:click={start}>
                                    <T id="presentation_control.start" />
                                </MaterialButton>
                            {/if}
                        </div>
                    </div>

                    <div class="box next">
                        <div class="label">
                            <b><T id="stage.next_slide" /></b>
                            <span>{nextWords}</span>
                        </div>
                        <div class="picture">
                            {#if next?.picture}
                                <img src={encodeFilePath(next.picture)} alt="" draggable="false" />
                            {/if}
                        </div>
                    </div>
                </div>

                <PowerPointNotes {notes} slide="{path} {index}" />
            </div>
        </div>
    {/if}
</div>

<style>
    .view {
        --live: #d92f3f;

        flex: 1;
        height: 100%;
        min-height: 0;

        display: flex;
        flex-direction: column;
    }

    .top {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 44px;
        padding: 5px 12px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .kind {
        opacity: 0.6;
    }
    .name {
        flex: 1;
        min-width: 0;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .message,
    .path {
        white-space: normal;
        overflow-wrap: anywhere;
        padding: 4px 20px;
    }
    .path {
        opacity: 0.6;
        font-size: 0.9em;
        user-select: text;
    }

    .body {
        flex: 1;
        min-height: 0;
        container-type: size;
    }
    .content {
        height: 100%;
        overflow: hidden auto;

        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 14px;
    }

    .slides {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        flex-shrink: 0;
        /* narrower in a low window, so there is room for the notes */
        width: min(100%, max(380px, 150cqh));
    }

    .box {
        min-width: 0;
        border: 2px solid var(--primary-lighter);
        border-radius: 5px;
        background-color: var(--primary-darkest);
        overflow: hidden;
    }
    .current {
        flex: 1.85;
    }
    .next {
        flex: 1;
    }
    .box.isLive {
        border-color: var(--live);
    }

    .label {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0 10px;
        padding: 5px 9px;
        font-size: 0.85em;
    }
    .label span {
        white-space: pre-wrap;
    }
    .isLive .label {
        color: white;
        background-color: var(--live);
    }

    .picture {
        position: relative;
        aspect-ratio: 16 / 9;

        display: flex;
        align-items: center;
        justify-content: center;

        background-color: black;
    }
    .picture img,
    .picture :global(video) {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
    .opening {
        color: white;
        opacity: 0.7;
        padding: 0 8px;
        white-space: normal;
        text-align: center;
    }
</style>
