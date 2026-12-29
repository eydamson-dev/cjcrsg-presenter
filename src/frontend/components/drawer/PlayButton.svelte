<script lang="ts">
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"

    /** if it's on the screen now */
    export let active = false
    export let play: () => void
    /** there is an "add to service" button in the corner */
    export let beside = false
    export let inset = 7
</script>

<!-- it must not select, drag or add the card -->
<div class="play" style="top: {inset}px;inset-inline-end: {inset + (beside ? 32 : 0)}px;" role="none" on:mousedown|stopPropagation on:click|stopPropagation on:dblclick|stopPropagation>
    <MaterialButton variant="outlined" title={active ? "clear.general" : "media.play"} style="padding: 0;width: 28px;height: 24px;justify-content: center;border-color: var(--secondary);" on:click={play}>
        <Icon id={active ? "clear" : "play"} size={0.8} white />
    </MaterialButton>
</div>

<style>
    .play {
        position: absolute;
        z-index: 3;
        display: flex;

        background-color: rgb(0 0 0 / 0.7);
        border-radius: 4px;
    }
</style>
