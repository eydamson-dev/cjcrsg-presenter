<script lang="ts">
    import { onDestroy } from "svelte"
    import { alertMessage, popupData } from "../../../stores"
    import Screens from "../../settings/Screens.svelte"
    import ChooseMonitor from "./ChooseMonitor.svelte"

    // the button, the menu and "error.display" set "activateOutput", the settings do not
    let byButton = false
    $: if ($alertMessage || $popupData.activateOutput) {
        if ($popupData.activateOutput) byButton = true
        alertMessage.set("")
        // the pop-up takes its title from here
        popupData.set(byButton ? { popupTitle: "popup.choose_monitor" } : {})
    }

    // the next pop-up must not get this title
    onDestroy(() => popupData.update((a) => (a.popupTitle === "popup.choose_monitor" ? {} : a)))
</script>

{#if byButton}
    <main>
        <ChooseMonitor />
    </main>
{:else}
    <main class="screens">
        <Screens />
    </main>
{/if}

<style>
    main {
        min-width: 50vw;
    }
    .screens {
        min-height: 310px;
    }
</style>
