<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { addToProject } from "../../../converters/project"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, popupData } from "../../../stores"
    import PowerPointChoice from "./PowerPointChoice.svelte"

    const paths: string[] = $popupData.paths || []
    // where they were dropped on the service
    const index: number | undefined = $popupData.index
    popupData.set({})

    function play() {
        activePopup.set(null)
        addToProject("ppt", paths, index)
    }
    function convert() {
        activePopup.set(null)
        sendMain(Main.IMPORT_FILES, { id: "powerpoint", paths })
    }
</script>

<PowerPointChoice on:play={play} on:convert={convert} />
