<script lang="ts">
    import Icon from "../helpers/Icon.svelte"

    export let icon: string
    export let name: string
</script>

<!-- at the bottom, as the words of a slide are mostly in the middle -->
<div class="backgroundName">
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
    .backgroundName span {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        line-height: 1.2rem;
    }
</style>
