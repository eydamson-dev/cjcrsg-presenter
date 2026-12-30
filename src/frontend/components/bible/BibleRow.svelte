<script lang="ts">
    import { tick } from "svelte"
    import { dictionary, drawerTabsData, scriptures } from "../../stores"
    import { translateText } from "../../utils/language"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import AllBibles from "./AllBibles.svelte"
    import { getBibleRow } from "./bibles"

    $: openId = $drawerTabsData.scripture?.activeSubTab || ""
    $: row = getBibleRow($scriptures, openId)

    let opened = false

    let listElem: HTMLElement | undefined
    $: scrollToOpen(listElem, openId, row)
    async function scrollToOpen(list: HTMLElement | undefined, _id: string, _row: any[]) {
        await tick()
        list?.querySelector(".isActive")?.scrollIntoView({ block: "nearest", inline: "nearest" })
    }

    // a mouse wheel scrolls up and down only
    function wheel(e: WheelEvent) {
        // not "listElem.scrollLeft =": that counts as a change of listElem, and would scroll back to the open Bible
        const list = listElem
        if (list && !e.shiftKey) list.scrollLeft += e.deltaY
    }
</script>

<div class="row">
    <div class="list" bind:this={listElem} on:wheel|passive={wheel}>
        {#each row as item (item.id)}
            <MaterialButton style="flex-shrink: 0;padding: 0 17px;border-radius: 0;white-space: nowrap;" title={item.name} isActive={item.id === openId} on:click={() => setDrawerTabData("scripture", item.id)}>
                <span class="name">{item.shortName}</span>
            </MaterialButton>
        {/each}
    </div>

    <MaterialButton class="allBiblesButton" style="flex-shrink: 0;gap: 4px;padding: 0 14px;border-radius: 0;background: var(--primary);" on:click={() => (opened = !opened)}>
        {translateText("bible.all_bibles", $dictionary)}
        <Icon id="arrow_down" white />
    </MaterialButton>
</div>

{#if opened}
    <AllBibles {openId} on:close={() => (opened = false)} />
{/if}

<style>
    .row {
        display: flex;
        flex-shrink: 0;
        height: 40px;
        border-bottom: 1px solid var(--primary-lighter);
        background-color: var(--primary-darkest);
    }
    .list {
        display: flex;
        flex: 1;
        min-width: 0;
        overflow: auto hidden;
        /* the wheel scrolls it, and a bar would lie over the names */
        scrollbar-width: none;
    }
    .name {
        max-width: 160px;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: bold;
    }
</style>
