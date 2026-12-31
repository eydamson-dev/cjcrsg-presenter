<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main, type ServiceImport } from "../../../../types/IPC/Main"
    import { addToProject } from "../../../converters/project"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, popupData } from "../../../stores"
    import { importInOrder, whenImportEnded } from "../../service/importToService"
    import PowerPointChoice from "./PowerPointChoice.svelte"

    const paths: string[] = $popupData.paths || []
    // the service they were chosen or dropped for, and where in it
    const service: ServiceImport = $popupData.service || {}
    // song files chosen together with them
    const songs: string[] = $popupData.songs || []
    popupData.set({})

    // the songs go after the PowerPoints
    let added: Promise<number> | undefined

    function play() {
        activePopup.set(null)
        added = Promise.resolve(paths.length)
        addToProject("ppt", paths, service.index, service)
    }
    function convert() {
        activePopup.set(null)
        const run = uid()
        added = whenImportEnded(run)
        sendMain(Main.IMPORT_FILES, { id: "powerpoint", paths, service: { ...service, run } })
    }

    // after either answer, and when closed without one
    onDestroy(() => {
        if (songs.length) importInOrder(songs, service, added)
    })
</script>

<PowerPointChoice on:play={play} on:convert={convert} />
