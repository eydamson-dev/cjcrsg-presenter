<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { alertUpdates, special, updateState, version } from "../../../stores"
    import { getUpdateData } from "../../../utils/checkForUpdates"
    import { registerPopupSubmit } from "../../../utils/popup"
    import T from "../../helpers/T.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import Loader from "../Loader.svelte"
    import UpdateNotes from "./UpdateNotes.svelte"
    import UpdateProgress from "./UpdateProgress.svelte"
    import UpdateReady from "./UpdateReady.svelte"

    let loading = true
    let hasError = false
    let latestVersion = ""
    let changelog = ""
    let hasUpdate = false
    // null until Electron has answered
    let canUpdate: boolean | null = null

    $: state = $updateState?.state
    // what is downloaded can be higher than what was found now, or the check did not work
    $: newVersion = $updateState?.state === "ready" ? $updateState.version : hasUpdate ? latestVersion : ""
    // the notes belong to the newest version only
    $: notes = newVersion && newVersion !== latestVersion ? "" : changelog
    $: canDownload = !!canUpdate && hasUpdate && state !== "ready" && state !== "downloading"

    // Enter never restarts
    registerPopupSubmit(() => {
        if (canDownload) download()
    })

    function download() {
        sendMain(Main.UPDATE_DOWNLOAD)
    }

    function updateSpecial(value: any, key: string) {
        special.update((a) => {
            if (!value) delete a[key]
            else a[key] = value

            return a
        })
    }

    async function checkUpdates() {
        try {
            const updateData = await getUpdateData($version)

            latestVersion = updateData.latestVersion
            changelog = updateData.changelog
            hasUpdate = updateData.hasUpdate
        } catch (error) {
            console.warn(error)
            hasError = true
        }

        loading = false
    }

    onMount(async () => {
        checkUpdates()
        canUpdate = (await requestMain(Main.CAN_UPDATE)) ?? null
    })
</script>

{#if newVersion}
    <p class="newVersion"><T id="about.new_version" />: <span class="number">{newVersion}</span></p>
    <p class="ownVersion"><T id="about.you_have" replace={[$version]} /></p>
{:else if loading}
    <div class="loading">
        <Loader />
    </div>
{:else if hasError}
    <p class="status"><T id="about.check_failed" /></p>
{:else}
    <p class="status">
        <Icon id="check" size={1.1} white={false} />
        <span><T id="about.newest" /><strong>{$version}</strong></span>
    </p>
{/if}

<div class="settings">
    <MaterialToggleSwitch label="settings.alert_updates" checked={$alertUpdates} defaultValue={true} on:change={(e) => alertUpdates.set(e.detail)} />
    <MaterialToggleSwitch label="settings.auto_updates" checked={$special.autoUpdates} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "autoUpdates")} />
</div>
<p class="tip"><T id="settings.auto_updates_tip" /></p>

<UpdateNotes changelog={notes} />

{#if canUpdate === false}
    <p class="built"><T id="about.built_from_code" /></p>
{:else if state === "ready"}
    <div class="ready">
        <UpdateReady />
    </div>
{:else if state === "downloading" || (state === "failed" && hasUpdate)}
    <UpdateProgress />
{:else if canDownload}
    <MaterialButton variant="contained" style="margin-top: 16px;" icon="download" on:click={download}>
        <T id="about.update_now" />
    </MaterialButton>
{/if}

<style>
    .status {
        display: flex;
        align-items: center;
        gap: 10px;
        margin: 0 0 14px;
        white-space: normal;
    }

    .newVersion {
        margin: 0 0 4px;
        font-weight: 600;
    }

    .number {
        color: var(--secondary);
    }

    .ownVersion {
        margin: 0 0 14px;
        opacity: 0.8;
        font-size: 0.9em;
    }

    .loading {
        display: flex;
        justify-content: center;
        margin-bottom: 14px;
    }

    .settings {
        display: flex;
        flex-direction: column;
    }

    .tip {
        margin: 8px 2px 14px;
        opacity: 0.8;
        font-size: 0.8em;
        white-space: normal;
    }

    .built {
        margin: 16px 0 0;
        white-space: normal;
    }

    .ready {
        margin-top: 16px;
    }
</style>
