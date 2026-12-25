<script lang="ts">
    import { onDestroy } from "svelte"
    import type { ProjectShowRef } from "../../../types/Projects"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { addToOpenService } from "./openService"

    export let item: ProjectShowRef
    /** on top of a picture */
    export let isCard = false

    // long enough to see it, and to not add it again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null

    function add() {
        if (isAdded || !addToOpenService(item)) return

        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)

        // the new item is at the end, and that can be below the others
        setTimeout(() => {
            const items = document.querySelectorAll(`#projectArea [id="show_${CSS.escape(item.id)}"]`)
            items[items.length - 1]?.scrollIntoView({ block: "nearest" })
        }, 50)
    }

    onDestroy(() => {
        if (addedTimeout) clearTimeout(addedTimeout)
    })
</script>

<!-- only add it, a card would also show it on the screen -->
<div class="add" class:isCard role="none" on:mousedown|stopPropagation on:click|stopPropagation on:dblclick|stopPropagation>
    <MaterialButton variant="outlined" title="context.addToProject" style="padding: 0;width: 28px;height: {isCard ? 24 : 20}px;justify-content: center;border-color: {isAdded ? 'transparent' : 'var(--secondary)'};" on:click={add}>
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
    .add.isCard {
        inset-inline-end: 7px;
        top: 7px;
        z-index: 3;
        transform: none;

        background-color: rgb(0 0 0 / 0.7);
        border-radius: 4px;
    }
</style>
