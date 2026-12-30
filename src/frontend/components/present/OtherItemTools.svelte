<script lang="ts">
    import type { CustomFont, Item } from "../../../types/Show"
    import BoxStyle from "../edit/tools/BoxStyle.svelte"

    // All of the app's own tools for one kind of item, as a row of buttons with small windows.
    // Text has its most used tools above this row.

    export let items: Item[]
    /** the item that the values are shown from */
    export let item: Item
    export let customLocalFonts: CustomFont[] = []
    /** under other tools */
    export let isBelow = false

    $: type = item.type || "text"
</script>

<div class="otherItemTools" class:isBelow>
    {#key type}
        <BoxStyle id={type} allSlideItems={items} {item} {customLocalFonts} />
    {/key}
</div>

<style>
    /* the windows are placed in it */
    .otherItemTools {
        position: relative;
        min-height: 9px;
        padding: 9px 14px;
    }
    .otherItemTools.isBelow {
        padding-top: 0;
    }
</style>
