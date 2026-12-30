<script lang="ts">
    import T from "../helpers/T.svelte"

    // one row of tools, with its name in front

    /** the key of its text */
    export let name: string
</script>

<!-- "editTools" keeps the text and the item selected -->
<div class="toolRow editTools">
    <span class="rowName"><T id={name} /></span>
    <div class="rowTools">
        <slot />
    </div>
</div>

<style>
    .toolRow {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        margin: 0 14px;
        padding: 9px 0;
        border-bottom: 1px solid color-mix(in srgb, var(--primary-lighter) 60%, transparent);
    }
    .toolRow:last-child {
        border-bottom: none;
    }

    .rowName {
        flex: 0 0 75px;
        min-width: 0;
        /* level with the first line of buttons */
        min-height: 32px;
        display: flex;
        align-items: center;

        font-size: 0.86em;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .rowTools {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 9px 16px;
    }
</style>
