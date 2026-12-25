<script lang="ts">
    import { onDestroy } from "svelte"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { addToOpenService } from "./openService"

    export let showId: string

    // long enough to see it, and to not add it again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null

    function add() {
        if (isAdded || !addToOpenService(showId)) return

        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)

        // the new item is at the end, and that can be below the others
        setTimeout(() => {
            const items = document.querySelectorAll(`#projectArea [id="show_${showId}"]`)
            items[items.length - 1]?.scrollIntoView({ block: "nearest" })
        }, 50)
    }

    onDestroy(() => {
        if (addedTimeout) clearTimeout(addedTimeout)
    })
</script>

<div class="add" class:isAdded>
    <MaterialButton variant="outlined" title="context.addToProject" style="padding: 0;width: 28px;height: 20px;justify-content: center;border-color: {isAdded ? 'transparent' : 'var(--secondary)'};" on:click={add}>
        <Icon id={isAdded ? "check" : "add"} size={0.8} white={!isAdded} />
    </MaterialButton>
</div>

<style>
    .add {
        position: absolute;
        inset-inline-end: 8px;
        top: 50%;
        transform: translateY(-50%);

        display: flex;
    }
</style>
