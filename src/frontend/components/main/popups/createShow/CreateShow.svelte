<script lang="ts">
    import { onDestroy } from "svelte"
    import { activePopup, quickTextCache } from "../../../../stores"
    import { translateText } from "../../../../utils/language"
    import T from "../../../helpers/T.svelte"
    import { makeRoomForItem } from "../../../service/drawerSpace"
    import MaterialMultiChoice from "../../../inputs/MaterialMultiChoice.svelte"
    import { createPresentation, createSong } from "./newItem"

    // the name is already typed when opened from a library search without any match
    const name = $quickTextCache.fromSearch ? $quickTextCache.name : ""
    onDestroy(() => quickTextCache.set({ name: "", text: "" }))

    const options = [
        { id: "song", name: translateText("create_show.song"), tip: translateText("create_show.song_tip"), title: translateText("new.song [Enter]"), icon: "song", customIcon: true },
        { id: "presentation", name: translateText("create_show.presentation"), tip: translateText("create_show.presentation_tip"), title: translateText("new.presentation [Ctrl+Enter]"), icon: "presentation", customIcon: true }
    ]

    let created = false
    function create(id: string) {
        // the popup stays for a moment while it fades out, so don't create a second one
        if (created) return
        created = true

        if (id === "song") createSong(name)
        else createPresentation(name)

        makeRoomForItem()
        activePopup.set(null)
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Enter" || e.shiftKey || e.altKey) return
        // a focused button handles this itself
        if (e.target instanceof Element && e.target.closest("button")) return

        e.preventDefault()
        create(e.ctrlKey || e.metaKey ? "presentation" : "song")
    }
</script>

<svelte:window on:keydown={keydown} />

<p class="question">
    <T id="create_show.question" />
    {#if name}<span class="name">{name}</span>{/if}
</p>

<MaterialMultiChoice {options} on:click={(e) => create(e.detail)} />

<style>
    .question {
        margin-bottom: 15px;
    }

    .name {
        color: var(--secondary);
        font-weight: bold;
    }
</style>
