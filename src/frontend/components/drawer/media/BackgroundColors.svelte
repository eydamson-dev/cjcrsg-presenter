<script lang="ts">
    import { dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import { BACKGROUND_COLORS } from "../../present/backgroundColors"
    import SelectElem from "../../system/SelectElem.svelte"
    import Card from "../Card.svelte"
    import { selectClicked } from "../mediaCardActions"
    import MediaGrid from "./MediaGrid.svelte"

    export let columns: number

    // "No background" has no color
    const colors: { color: string | null; name: string }[] = [{ color: null, name: "present.no_background" }, ...BACKGROUND_COLORS]
</script>

<div class="colors">
    <MediaGrid items={colors} {columns} let:item>
        {#if item}
            <SelectElem id="background_color" class="context #color_card" data={{ color: item.color }} draggable fill>
                <!-- lower than a picture, so more colors are in view -->
                <Card resolution={{ width: 12, height: 5 }} width={100} label={translateText(item.name, $dictionary)} on:click={(e) => selectClicked(e, "background_color", { color: item.color })}>
                    {#if item.color}
                        <div class="color" style="background-color: {item.color};" />
                    {:else}
                        <div class="none"><T id="main.none" /></div>
                    {/if}
                </Card>
            </SelectElem>
        {/if}
    </MediaGrid>
</div>

<style>
    .colors {
        display: contents;
    }

    .color,
    .none {
        width: 100%;
        height: 100%;
    }
    .none {
        display: flex;
        align-items: center;
        justify-content: center;
    }
</style>
