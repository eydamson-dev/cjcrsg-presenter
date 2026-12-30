<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { os, outputs, outputState } from "../../../stores"
    import { triggerClickOnEnterSpace } from "../../../utils/clickable"
    import T from "../../helpers/T.svelte"
    import PreviewOutput from "../../output/preview/PreviewOutput.svelte"
    import { getMonitorOutputId, getMonitorRows, getOutputMonitor, moveToMonitor, sortMonitors, type Monitor } from "../outputButton"
    import Tip from "../Tip.svelte"

    // the width of the largest monitor, the others are as much smaller as they are in real
    const PICTURE_WIDTH = 270

    let monitors: Monitor[] = []

    // a monitor can be connected or taken off, and the app moved, while this is open
    let shown = ""
    async function load() {
        const list = await requestMain(Main.GET_DISPLAYS)
        if (!list) return

        const text = JSON.stringify(list)
        if (text === shown) return
        shown = text
        monitors = sortMonitors(list)
    }
    load()
    const loading = setInterval(load, 1000)
    onDestroy(() => clearInterval(loading))

    $: rows = getMonitorRows(monitors)
    $: largest = Math.max(...monitors.map((a) => a.bounds.width))

    $: outputId = getMonitorOutputId($outputs, monitors)
    $: output = $outputs[outputId]
    $: inUse = getOutputMonitor(output, monitors)?.id
    $: isOn = $outputState.some((a) => a.id === outputId && a.active === true)
    $: locked = !!output?.boundsLocked || !!output?.forcedResolution?.width
</script>

{#if $os.wayland}
    <Tip type="warning" value="Wayland restricts automatic output positioning. Launch CJCRSG Presenter with --ozone-platform=x11 for better output control." bottom={20} />
{/if}

{#if !monitors.length}
    <p class="line"><T id="remote.loading" /></p>
{:else}
    {#if output?.boundsLocked}
        <Tip value="settings.output_locked" bottom={20} />
    {:else}
        <p class="line"><T id={monitors.length === 1 ? "screen.one_monitor" : "screen.click_monitor"} /></p>
    {/if}

    {#each rows as row}
        <div class="row">
            {#each row as monitor (monitor.id)}
                {@const number = monitors.indexOf(monitor) + 1}
                {@const used = !monitor.hasApp && monitor.id === inUse}
                {@const disabled = !!monitor.hasApp || locked}

                <div class="monitor" class:app={monitor.hasApp} style="flex-basis: {(PICTURE_WIDTH * monitor.bounds.width) / largest}px;">
                    <div class="picture" class:used class:disabled style="aspect-ratio: {monitor.bounds.width} / {monitor.bounds.height};" data-title="{monitor.bounds.width} × {monitor.bounds.height}" role="button" tabindex={disabled ? -1 : 0} aria-disabled={disabled} on:click={() => (disabled ? null : moveToMonitor(outputId, monitor))} on:keydown={triggerClickOnEnterSpace}>
                        {#if used}
                            <PreviewOutput {outputId} disableTransitions />
                        {:else}
                            <span class="number">{number}</span>
                        {/if}
                    </div>

                    <p class="name"><T id="screen.monitor" /> {number}</p>
                    {#if monitor.hasApp}
                        <p><T id="screen.app_here" /></p>
                    {:else if used && isOn}
                        <p class="on"><T id="screen.on_screen_here" /></p>
                    {/if}
                </div>
            {/each}
        </div>
    {/each}
{/if}

<style>
    .line {
        text-align: center;
        margin-bottom: 20px;
    }

    .row {
        display: flex;
        justify-content: center;
        align-items: flex-start;
        gap: 22px;
    }
    .row + .row {
        margin-top: 15px;
    }

    .monitor {
        flex-grow: 0;
        flex-shrink: 1;
        min-width: 0;
        text-align: center;
    }

    .picture {
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;

        background-color: var(--primary-darkest);
        border: 3px solid var(--primary-lighter);
        border-radius: 5px;
        cursor: pointer;
    }
    .picture:not(.disabled):hover,
    .picture:not(.disabled):focus-visible {
        border-color: var(--secondary);
    }
    .picture.disabled {
        cursor: default;
    }
    .picture.used,
    .picture.used:hover {
        border-color: var(--red);
    }

    .number {
        font-size: 2.4em;
        font-weight: bold;
    }

    .name {
        margin-top: 8px;
        font-weight: bold;
    }
    .on {
        font-weight: bold;
    }

    .monitor.app {
        opacity: 0.5;
    }
</style>
