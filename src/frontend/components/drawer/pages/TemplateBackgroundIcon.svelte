<script lang="ts">
    import type { Media } from "../../../../types/Show"
    import { playerVideos } from "../../../stores"
    import Icon from "../../helpers/Icon.svelte"

    /** an online player or an input, which would be too heavy to open in every template */
    export let background: Media
    export let size = 20

    $: player = background.type === "player" ? $playerVideos[background.path || ""] || background.data : null
    $: thumbnail = player?.type === "youtube" ? `https://i.ytimg.com/vi/${player.id}/sddefault.jpg` : player?.type === "vimeo" ? `https://vumbnail.com/${player.id}_medium.jpg` : ""
    $: icon = player?.type === "website" ? "web" : background.type || "player"
</script>

<div class="background">
    {#if thumbnail}
        <img class="thumbnail" src={thumbnail} alt={background.name} loading="lazy" />
    {:else}
        <Icon id={icon} {size} white />
    {/if}
</div>

<style>
    .background {
        position: absolute;
        inset: 0;

        display: flex;
        align-items: center;
        justify-content: center;
    }

    .thumbnail {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
</style>
