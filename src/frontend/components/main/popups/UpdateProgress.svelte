<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, updateState } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    const toMegabytes = (bytes: number) => String(Math.round(bytes / 1_000_000))
</script>

{#if $updateState?.state === "downloading"}
    {@const { done, total } = $updateState}

    <div class="progress">
        <div class="line">
            <span><T id="about.downloading" /></span>
            {#if total}
                <span class="size"><T id="about.megabytes" replace={[toMegabytes(done), toMegabytes(total)]} /></span>
            {/if}
        </div>
        <div class="bar">
            <div class="fill" style="width: {total ? Math.min(100, (done / total) * 100) : 0}%;" />
        </div>
    </div>

    <div class="buttons">
        <MaterialButton variant="outlined" style="flex: 1;" on:click={() => sendMain(Main.UPDATE_STOP)}>
            <T id="media.stop" />
        </MaterialButton>
        <MaterialButton variant="contained" style="flex: 1;" on:click={() => activePopup.set(null)}>
            <T id="about.go_on" />
        </MaterialButton>
    </div>
{:else if $updateState?.state === "failed"}
    <p class="failed"><T id="about.failed" /></p>

    <div class="buttons">
        <MaterialButton variant="contained" style="flex: 1;" on:click={() => sendMain(Main.UPDATE_DOWNLOAD)}>
            <T id="presentation_control.try_again" />
        </MaterialButton>
    </div>
{/if}

<style>
    .progress {
        margin-top: 18px;
    }

    .line {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 8px;
        font-size: 0.9em;
    }

    .size {
        opacity: 0.8;
    }

    .bar {
        height: 8px;
        border-radius: 4px;
        background-color: var(--primary-darkest);
        overflow: hidden;
    }

    .fill {
        height: 100%;
        background-color: var(--secondary);
        transition: width 0.3s ease;
    }

    .failed {
        margin: 18px 0 0;
        white-space: normal;
    }

    .buttons {
        display: flex;
        gap: 10px;
        margin-top: 16px;
    }
</style>
