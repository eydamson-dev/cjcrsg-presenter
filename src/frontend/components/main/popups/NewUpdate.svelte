<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, popupData, updateState, version } from "../../../stores"
    import { registerPopupSubmit } from "../../../utils/popup"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import UpdateNotes from "./UpdateNotes.svelte"
    import UpdateProgress from "./UpdateProgress.svelte"
    import UpdateReady from "./UpdateReady.svelte"

    $: state = $updateState?.state
    $: isReady = state === "ready"

    // Enter never restarts: the window can open by itself while somebody types
    registerPopupSubmit(() => {
        if (!isReady && state !== "downloading") download()
    })

    function download() {
        sendMain(Main.UPDATE_DOWNLOAD)
    }

    function close() {
        activePopup.set(null)
    }
</script>

{#if isReady}
    <UpdateReady />
{:else}
    <p class="version"><T id="about.you_have" replace={[$version]} /></p>

    <UpdateNotes changelog={$popupData?.changelog} />

    {#if state === "downloading" || state === "failed"}
        <UpdateProgress />
    {:else}
        <div class="buttons">
            <MaterialButton variant="outlined" style="flex: 1;" on:click={close}>
                <T id="about.later" />
            </MaterialButton>
            <MaterialButton variant="contained" style="flex: 1;" icon="download" on:click={download}>
                <T id="about.update_now" />
            </MaterialButton>
        </div>
    {/if}
{/if}

<style>
    .version {
        margin: 0 0 14px;
        opacity: 0.8;
        font-size: 0.9em;
        white-space: normal;
    }

    .buttons {
        display: flex;
        gap: 10px;
        margin-top: 16px;
    }
</style>
