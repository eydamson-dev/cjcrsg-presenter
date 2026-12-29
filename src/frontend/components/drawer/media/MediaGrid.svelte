<script lang="ts">
    import { debounce } from "@tanstack/pacer"
    import { tick } from "svelte"

    export let items: any[] = []
    /** what is chosen with the zoom, fewer are shown when the cards would be too small for their buttons */
    export let columns = 1

    const MIN_CARD_WIDTH = 100
    let width = 0
    $: shownColumns = width ? Math.max(1, Math.min(columns, Math.floor(width / MIN_CARD_WIDTH))) : columns

    let cardHeight = 0

    let customCard: HTMLDivElement | undefined
    let ready = false
    $: if (customCard && shownColumns) initialize()
    async function initialize() {
        // measured after the card has its new width
        await tick()
        if (!customCard) return
        cardHeight = customCard.offsetHeight
        ready = true
    }

    let scrollYPos = 0
    let lastUpdate = 0
    let scrollUpdateFrame: number | null = null

    const debouncedScroll = debounce(
        (scrollTop: number) => {
            scrollYPos = scrollTop

            // update if scrolling more than 0.4 card up/down
            let extraMargin = cardHeight * 0.4
            if (scrollYPos > lastUpdate + extraMargin || scrollYPos < lastUpdate - extraMargin) {
                lastUpdate = scrollYPos

                if (scrollUpdateFrame) cancelAnimationFrame(scrollUpdateFrame)
                scrollUpdateFrame = requestAnimationFrame(() => {
                    updateVisibleItems()
                    scrollUpdateFrame = null
                })
            }
        },
        { wait: 32 }
    ) // ~30fps debouncing for smooth scrolling

    function scroll(e) {
        debouncedScroll(e.target.scrollTop)
    }

    const margin = 250

    let viewHeight = 0
    let verticalCardsVisible = 0
    $: verticalCardsVisible = Math.ceil((viewHeight + margin * 2) / cardHeight)

    let firstItemIndex = 0
    let lastItemIndex = 0

    // update on ready, items changed, or columns changed
    $: if (ready && items && shownColumns && cardHeight) updateVisibleItems(true)
    function updateVisibleItems(update = false) {
        let top = Math.max(0, scrollYPos - margin)
        let firstVerticalItemIndex = Math.floor(top / cardHeight)
        let lastVerticalItemIndex = firstVerticalItemIndex + verticalCardsVisible

        let newFirst = firstVerticalItemIndex * shownColumns
        let newLast = lastVerticalItemIndex * shownColumns + shownColumns

        if (update) {
            firstItemIndex = newFirst
            lastItemIndex = newLast
            return
        }

        if (newLast > lastItemIndex) {
            // scrolling down
            firstItemIndex = newFirst
            if (newLast > items.length) {
                lastItemIndex = items.length
                return
            }
            lastItemIndex = newLast - shownColumns

            slowlyChange("last")
            return
        }

        if (newFirst < firstItemIndex) {
            // scrolling up
            lastItemIndex = newLast
            if (newFirst < 1) {
                firstItemIndex = 0
                return
            }
            firstItemIndex = newFirst + shownColumns - 1

            slowlyChange("first")
            return
        }
    }

    let animationFrame: number | null = null
    function slowlyChange(type: "last" | "first", steps: number = shownColumns - 1) {
        if (steps < 1) return

        if (animationFrame) cancelAnimationFrame(animationFrame)

        animationFrame = requestAnimationFrame(() => {
            if (type === "last") lastItemIndex++
            else if (type === "first") firstItemIndex--

            if (steps > 1) {
                slowlyChange(type, steps - 1)
            } else {
                animationFrame = null
            }
        })
    }

    let lazyLoader = 0
    let lazyLoadFrame: number | null = null
    $: if (ready && items?.length) lazyLoad(true)
    function lazyLoad(start = false) {
        if (start) {
            lazyLoader = 0
            if (lazyLoadFrame) cancelAnimationFrame(lazyLoadFrame)
        }

        lazyLoader++

        if (lazyLoader > lastItemIndex) {
            lazyLoader = items.length
        } else if (lazyLoader < items.length) {
            lazyLoadFrame = requestAnimationFrame(() => lazyLoad())
        }
    }
</script>

<div class="grid" on:scroll={scroll} bind:clientHeight={viewHeight} bind:clientWidth={width}>
    {#each items as item, i}
        {#if i === 0}
            <div bind:this={customCard} class="card" style="width: {100 / shownColumns}%;">
                <slot {item} />
            </div>
        {:else if i > lazyLoader || i < firstItemIndex || i > lastItemIndex}
            <div style="width: {100 / shownColumns}%;height: {cardHeight}px;"></div>
        {:else}
            <!-- WIP fade in -->
            <div class="card" style="width: {100 / shownColumns}%;">
                <slot {item} />
            </div>
        {/if}
    {/each}
    <!-- it gets the values of the rows if it has none -->
    <slot name="end" item={null} />
</div>

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        padding: 5px;

        width: 100%;
        height: 100%;

        overflow-y: auto;
        overflow-x: hidden;

        padding-bottom: 60px;
    }

    .card {
        display: flex;
        flex-direction: column;
    }
</style>
