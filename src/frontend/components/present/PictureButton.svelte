<script lang="ts">
    import { createEventDispatcher, onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, sendMain } from "../../IPC/main"
    import { mediaExtensions } from "../../values/extensions"
    import MaterialButton from "../inputs/MaterialButton.svelte"

    export let disabled = false

    const dispatch = createEventDispatcher<{ picked: string }>()

    const id = `present_${uid(5)}`
    const pick = () => sendMain(Main.OPEN_FILE, { channel: "MEDIA", id, filter: { name: "Media", extensions: mediaExtensions }, multiple: false })
    const listenerId = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id === id && data.channel === "MEDIA" && data.files?.[0]) dispatch("picked", data.files[0])
    })
    onDestroy(() => destroyMain(listenerId))
</script>

<MaterialButton variant="outlined" style="padding: 7px 12px;" icon="image" {disabled} on:click={pick}><slot /></MaterialButton>
