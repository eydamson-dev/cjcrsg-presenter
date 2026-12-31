<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { addToProject } from "../../../converters/project"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, popupData } from "../../../stores"
    import PowerPointChoice from "./PowerPointChoice.svelte"

    const paths: string[] = $popupData.paths || []
    popupData.set({})

    function play() {
        activePopup.set(null)
        addToProject("ppt", paths)
    }
    function convert() {
        activePopup.set(null)
        sendMain(Main.IMPORT_FILES, { id: "powerpoint", paths })
    }
</script>

<PowerPointChoice on:play={play} on:convert={convert} />
