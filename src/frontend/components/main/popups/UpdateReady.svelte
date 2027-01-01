<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { sendMain } from "../../../IPC/main"
    import { activePopup } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // "Restart now" comes where "Go on working" was, so a press in the first moment was meant for that one
    const shownTime = Date.now()

    let isRestarting = false
    function restart() {
        if (isRestarting || Date.now() - shownTime < 800) return
        isRestarting = true
        sendMain(Main.UPDATE_RESTART)
    }
</script>

<p class="text"><T id="about.restart_text" /></p>

<div class="buttons">
    <MaterialButton variant="outlined" style="flex: 1;" on:click={() => activePopup.set(null)}>
        <T id="about.later_close" />
    </MaterialButton>
    <MaterialButton variant="contained" style="flex: 1;" on:click={restart}>
        <T id="about.restart_now" />
    </MaterialButton>
</div>

<style>
    .text {
        margin: 0;
        line-height: 1.5;
        white-space: normal;
    }

    .buttons {
        display: flex;
        gap: 10px;
        margin-top: 16px;
    }
</style>
