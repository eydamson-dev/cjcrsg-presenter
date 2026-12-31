<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { addToProject } from "../../../converters/project"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, popupData } from "../../../stores"
    import { importInOrder, whenShowsAdded } from "../../service/importToService"
    import PowerPointChoice from "./PowerPointChoice.svelte"

    const paths: string[] = $popupData.paths || []
    // where they were dropped on the service
    const index: number | undefined = $popupData.index
    // song files chosen together with them
    const songs: string[] = $popupData.songs || []
    popupData.set({})

    // the songs go after the PowerPoints
    let added = 0
    let converted: Promise<void> | undefined

    function play() {
        activePopup.set(null)
        added = paths.length
        addToProject("ppt", paths, index)
    }
    function convert() {
        activePopup.set(null)
        added = paths.length
        if (songs.length) converted = whenShowsAdded(paths.length)
        sendMain(Main.IMPORT_FILES, { id: "powerpoint", paths, service: { index } })
    }

    // after either answer, and when closed without one
    onDestroy(() => {
        if (songs.length) importInOrder(songs, index === undefined ? undefined : index + added, converted)
    })
</script>

<PowerPointChoice on:play={play} on:convert={convert} />
