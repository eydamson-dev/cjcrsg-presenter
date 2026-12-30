<script lang="ts">
    import Icon from "../helpers/Icon.svelte"

    export let icon: string
    export let name: string
</script>

<!-- at an edge, as the words of a slide are mostly in the middle. A website's name is at the top, as a Bible reference is at the bottom -->
<div class="backgroundName" class:top={icon === "web"}>
    <Icon id={icon} size={1.2} style="fill: white;" />
    <span>{name}</span>
</div>

<style>
    .backgroundName {
        position: absolute;
        inset: 0;

        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 5px;
        padding: 6px;

        color: white;
        background-color: #1c1f2b;
        font-size: 0.8em;
    }
    .backgroundName.top {
        align-items: flex-start;
    }
    .backgroundName span {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        line-height: 1.2rem;
    }
</style>
