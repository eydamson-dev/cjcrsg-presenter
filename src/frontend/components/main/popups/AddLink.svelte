<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { addProjectItem } from "../../../converters/project"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, playerVideos } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import { makeRoomForItem } from "../../service/drawerSpace"
    import { getLinkName, readLink } from "../../service/onlineLink"

    // paste any link, and it's added to the open service

    let value = ""
    let isLoading = false
    let isClosed = false
    onDestroy(() => (isClosed = true))

    $: link = readLink(value)

    async function add() {
        if (!link || isLoading) return
        const { type, id } = link

        let playerId = Object.entries($playerVideos).find(([_, a]) => a.type === type && a.id === id)?.[0]
        if (!playerId) {
            isLoading = true
            const name = await getLinkName(link)
            isLoading = false
            if (isClosed) return

            const newId = uid()
            playerVideos.update((a) => ({ ...a, [newId]: { type, id, name } }))
            if (type === "website") sendMain(Main.WEBSITE_CAPTURE, { id: newId, action: "thumbnail", url: id })
            playerId = newId
        }

        addProjectItem({ id: playerId, type: "player", data: { type, id, name: $playerVideos[playerId].name } })
        makeRoomForItem()
        activePopup.set(null)
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Enter") add()
    }
</script>

<div class="link">
    <p class="tip"><T id="start.link_tip" /></p>

    <MaterialTextInput id="link" label="start.link" {value} placeholder="https://www.youtube.com/watch?v=…" autofocus pasteBtn={!value} disabled={isLoading} on:input={(e) => (value = e.detail)} on:change={(e) => (value = e.detail)} on:keydown={keydown} />

    {#if value.trim() && !link}
        <p class="tip"><T id="start.not_a_link" /></p>
    {/if}

    <MaterialButton id="addLink" variant="contained" icon="add" style="width: 100%;justify-content: center;padding: 9px;" disabled={!link || isLoading} on:click={add}>
        <T id={isLoading ? "remote.loading" : "start.add_to_service"} />
    </MaterialButton>
</div>

<style>
    .link {
        display: flex;
        flex-direction: column;
        gap: 12px;

        width: 480px;
        max-width: 100%;
    }

    .tip {
        overflow: initial;
        white-space: normal;
        font-size: 0.9em;
        opacity: 0.8;
    }
</style>
