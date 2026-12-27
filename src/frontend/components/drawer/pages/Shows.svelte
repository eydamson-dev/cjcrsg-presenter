<script lang="ts">
    import { onMount } from "svelte"
    // import VirtualList from "@sveltejs/svelte-virtual-list"
    // import VirtualList from "./VirtualList2.svelte"
    import type { ShowList } from "../../../../types/Show"
    import { ShowObj } from "../../../classes/Show"
    import { activeEdit, activeFocus, activePopup, activeProfile, activeProject, activeShow, activeTagFilter, categories, dictionary, drawer, focusedArea, focusMode, labelsDisabled, shows, sorted, sortedShowsList } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import { formatSearch, showSearch } from "../../../utils/search"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { updateShowsList } from "../../helpers/show"
    import { dateToString } from "../../helpers/time"
    import FloatingInputs from "../../input/FloatingInputs.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import ShowButton from "../../inputs/ShowButton.svelte"
    import AddToService from "../../service/AddToService.svelte"
    import NewItemButtons from "../../service/NewItemButtons.svelte"
    import { canAddToService } from "../../service/openService"
    import Autoscroll from "../../system/Autoscroll.svelte"
    import Center from "../../system/Center.svelte"
    import SelectElem from "../../system/SelectElem.svelte"
    import { getShowKind } from "../alsoFound"
    import AlsoFound from "../AlsoFound.svelte"
    import VirtualList from "../VirtualList.svelte"

    export let active: string | null
    export let searchValue: string

    $: query = searchValue.trim()
    $: isSearching = formatSearch(query).trim().length > 1
    $: showsSorted = $sortedShowsList

    // // don't update unless it's changed
    // let updatedSorted: typeof showsSorted = []
    // $: if (showsSorted) updateSorted()
    // function updateSorted() {
    //     if (JSON.stringify(updateSorted) !== JSON.stringify(updatedSorted)) updatedSorted = clone(showsSorted)
    // }

    $: profile = $activeProfile ? getAccess("shows") : {}
    $: readOnly = profile.global === "read"

    let filteredShows: ShowList[] = []
    let filteredStored: ShowList[] = []
    $: filteredStored = filteredShows =
        active === "all"
            ? showsSorted.filter((a) => !$categories[a?.category || ""]?.isArchive && profile[a?.category || ""] !== "none")
            : // : active === "number" ? sortByNameAndNumber(showsSorted.filter((a) => a.quickAccess?.number), "asc")
              active === "locked"
              ? showsSorted.filter((a) => a.locked)
              : showsSorted.filter((s) => profile[s?.category || ""] !== "none" && (active === s.category || (active === "unlabeled" && (s.category === null || !$categories[s.category]))))

    export let firstMatch: null | any = null

    // nothing to show: offer to make it, with the searched name
    $: libraryEmpty = !filteredStored.length && !showsSorted.some((a) => !$categories[a?.category || ""]?.isArchive && profile[a?.category || ""] !== "none")
    $: newName = isSearching ? query.charAt(0).toUpperCase() + query.slice(1) : ""

    $: drawerIsClosed = $drawer.height <= 40
    let shouldUpdate = false
    // update when drawer is opened if it has changes
    $: if (shouldUpdate && !drawerIsClosed) search()

    // reduce lag by only refreshing full list when not typing for 100 ms
    let isTyping: NodeJS.Timeout | null = null
    $: largeList = filteredStored.length > 300
    $: if (searchValue && largeList) typing()
    function typing() {
        if (isTyping) clearTimeout(isTyping)
        isTyping = setTimeout(() => {
            isTyping = null
            search()
        }, 100)
    }

    // let scrolledToTop = ""
    let createFromSearch = false
    let lastQuery = ""
    $: if (query !== undefined || filteredStored || $activeTagFilter) search()
    // after the search, or it has the result of the last letter
    $: showNewButtons = !readOnly && !filteredShows.length && (isSearching || libraryEmpty)
    function search() {
        if (isTyping) return
        // don't update if drawer is closed
        // updates to this lags the editor when moving/resizing items, if many shows in list
        if (drawerIsClosed) {
            shouldUpdate = true
            return
        }
        shouldUpdate = false

        const queryChanged = query !== lastQuery
        lastQuery = query

        if (isSearching) {
            filteredShows = showSearch(query, filterByTags(filteredStored, $activeTagFilter))

            // a new query starts the keyboard selection over at the top result
            if (queryChanged) clearSearchSelection()
            else if ($activeShow?.data?.searchInput && !filteredShows.some((a) => a.id === $activeShow?.id)) clearSearchSelection()

            firstMatch = filteredShows[0] || null

            // if nothing matches (or match confidence is very low on long search)
            if (!showLoading && (!filteredShows.length || (active === "all" && query.length > 5 && (firstMatch?.match || 0) < 48))) {
                firstMatch = "SEARCH_CREATE"
                createFromSearch = true
            } else {
                createFromSearch = false
            }

            // scroll to top
            if (queryChanged) setTimeout(() => document.querySelector(".drawer svelte-virtual-list-viewport")?.scrollTo(0, 0))
        } else {
            filteredShows = filterByTags(clone(filteredStored), $activeTagFilter)
            firstMatch = null
            createFromSearch = false
            clearSearchSelection()
        }
    }

    function clearSearchSelection() {
        if (!$activeShow?.data?.searchInput) return
        activeShow.update((a) => {
            delete a!.data
            return a
        })
    }

    function filterByTags(shows, tags: string[]) {
        if (!tags.length) return shows

        return shows.filter((a) => {
            return !tags.find((tagId) => !a.quickAccess?.tags?.includes(tagId))
        })
    }

    let showLoading = false
    function keydown(e: KeyboardEvent) {
        if (e.target?.closest?.(".drawer_search")) {
            // get preview of shows
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault()
                createFromSearch = false
                let currentIndex = filteredShows.findIndex((a) => a.id === $activeShow?.id)
                let newIndex = 0
                if (currentIndex < 0) newIndex = e.key === "ArrowDown" ? 0 : filteredShows.length - 1
                else newIndex = e.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1
                if (newIndex < 0 || newIndex >= filteredShows.length) return

                activeShow.set({ id: filteredShows[newIndex].id, type: "show", data: { searchInput: true } })

                showLoading = true
                setTimeout(() => (showLoading = false), 500)
            }
            return
        }

        if (e.target?.closest?.("input") || e.target?.closest?.(".edit") || (!e.ctrlKey && !e.metaKey) || !filteredShows?.length) return
        if ($activeEdit.items.length) return

        let id = ""
        if (e.key === "ArrowRight") {
            if (!$activeShow || ($activeShow.type !== undefined && $activeShow.type !== "show")) id = filteredShows[0].id
            else {
                let currentIndex: number = filteredShows.findIndex((a) => a.id === $activeShow!.id)
                if (currentIndex < filteredShows.length - 1) id = filteredShows[currentIndex + 1].id
            }
        } else if (e.key === "ArrowLeft") {
            if (!$activeShow || ($activeShow.type !== undefined && $activeShow.type !== "show")) id = filteredShows[filteredShows.length - 1].id
            else {
                let currentIndex: number = filteredShows.findIndex((a) => a.id === $activeShow!.id)
                if (currentIndex > 0) id = filteredShows[currentIndex - 1].id
            }
        }

        if (id) {
            if ($focusMode) activeFocus.set({ id, type: "show" })
            else activeShow.set({ id, type: "show" })
        }
    }

    $: showWithNumber = filteredShows.some((a) => a.quickAccess?.number)
    $: sortType = $sorted.shows?.type || "name"
    $: modifiedType = ["modified", "created", "used"].includes(sortType.replace("_old", "")) ? sortType.replace("_old", "") : "modified"
    // All sortable columns share the same metadata so the UI + store stay in sync
    $: sortHeaders = [{ id: "name", style: "flex: 1;", label: translateText("show.name"), asc: "name", desc: "name_des", default: "asc" }, ...(showWithNumber ? [{ id: "number", style: "min-width: var(--number-width);", label: translateText("meta.number"), asc: "number", desc: "number_des", default: "asc" }] : []), { id: "modified", style: "min-width: var(--modified-width);", label: translateText(`info.${modifiedType}`), asc: `${modifiedType}_old`, desc: modifiedType, default: "desc" }]

    function toggleSort(columnId: string) {
        const definition = sortHeaders.find((header) => header.id === columnId)
        if (!definition) return

        const currentType = $sorted.shows?.type || "name"
        let nextType: string = definition.default === "desc" ? definition.desc : definition.asc
        if (currentType === definition.asc) nextType = definition.desc
        else if (currentType === definition.desc) nextType = definition.asc

        sorted.update((state) => {
            if (!state.shows) state.shows = {}
            state.shows.type = nextType
            return state
        })

        updateShowsList($shows)
    }

    function createShow(e: any, border = false) {
        if (border && e.target?.closest("button")) return

        const { ctrl } = e.detail
        if (ctrl) {
            let show = new ShowObj()
            const selectedIndex = $activeShow?.index === undefined ? undefined : $activeShow.index + 1
            history({ id: "UPDATE", newData: { data: show, remember: { project: $activeProject, index: selectedIndex } }, location: { page: "show", id: "show" } })
        } else {
            activePopup.set("show")
        }
    }

    // let listElem: HTMLElement | null = null
    // let scrollElem: HTMLElement | null = null
    // $: if (listElem && active) setTimeout(updateScrollElem)
    // function updateScrollElem() {
    //     scrollElem = listElem?.querySelector("svelte-virtual-list-viewport") || null
    // }

    $: showWithNonExistentCategory = active === "unlabeled" && filteredStored.some((s) => s.category)
    function createNonExistentCategories() {
        const nonexistentCategories = [...new Set(filteredStored.map((s) => s.category))] as string[]

        categories.update((a) => {
            nonexistentCategories.forEach((id) => {
                if (a[id]) return
                a[id] = { name: translateText("main.unnamed") }
            })
            return a
        })
    }

    function getKindName(show: ShowList, _updater: any) {
        const kind = getShowKind(show)
        return kind ? translateText(`create_show.${kind}`) : ""
    }

    let activeIsSearch = true
    onMount(() => {
        const searchInput = document.querySelector(".drawer")?.querySelector(".search")
        searchInput?.addEventListener("focus", () => (activeIsSearch = true))
        searchInput?.addEventListener("blur", () => (activeIsSearch = false))
    })
</script>

<svelte:window on:keydown={keydown} />

<Autoscroll style="overflow-y: auto;flex: 1;">
    <!-- bind:this={listElem} -->
    <div class="column {readOnly ? '' : 'context #drawer_show'}" class:canAddToService={$canAddToService} on:mouseup={() => focusedArea.set("show_drawer")}>
        {#if createFromSearch && isSearching && activeIsSearch && !showNewButtons}
            <div class="warning">
                <!-- role="none" on:click={createNew} -->
                <p style="padding: 6px 8px;"><T id="show.enter_create" />: <span style="color: var(--secondary);font-weight: bold;">{query[0]?.toUpperCase() + query.slice(1)}</span></p>
            </div>
        {/if}

        {#if filteredShows.length}
            {#if isSearching}
                <!-- the best match is first, whatever the sorting is -->
                <div class="found-header">
                    <b><T id="show.{active === 'all' ? 'in_library' : 'in_category'}" /></b>
                    <span class="hint">{filteredShows.length}</span>
                </div>
            {:else}
                <div class="sort-header" role="group">
                    {#each sortHeaders as header}
                        {@const direction = sortType === header.asc ? "asc" : sortType === header.desc ? "desc" : ""}
                        {@const isActive = direction !== ""}

                        <MaterialButton style="{header.style}justify-content: {header.id === 'name' ? 'flex-start' : 'center'};" {isActive} on:click={() => toggleSort(header.id)} title={header.label}>
                            <p>{header.label}</p>
                            {#if direction}
                                <span class="sort-indicator">
                                    <Icon id={direction === "asc" ? "arrow_down" : "arrow_up"} size={1.3} white />
                                </span>
                            {/if}
                        </MaterialButton>
                    {/each}
                </div>
            {/if}

            <!-- reload list when changing category or sort -->
            {#key `${active}_${sortType}`}
                <VirtualList items={filteredShows} let:item={show} activeIndex={!isSearching || $activeShow?.data?.searchInput ? filteredShows.findIndex((a) => a.id === $activeShow?.id) : -1}>
                    <SelectElem id="show_drawer" data={{ id: show.id }} shiftRange={filteredShows} draggable>
                        {#if !isSearching || show.match}
                            <div class="item">
                                <ShowButton id={show.id} {show} icon data={isSearching ? getKindName(show, $dictionary) : dateToString(show.timestamps?.[sortType.replace("_old", "")] || show.timestamps?.modified || show.timestamps?.created || "", true)} class="#drawer_show_button" match={show.match || null} searchValue={query} isFirst={firstMatch?.id === show.id && activeIsSearch} />

                                {#if $canAddToService}
                                    <AddToService item={{ id: show.id }} />
                                {/if}
                            </div>
                        {/if}
                    </SelectElem>

                    <AlsoFound slot="end" />
                </VirtualList>
            {/key}
        {:else if showNewButtons}
            <Center style={isSearching ? "height: auto;flex-shrink: 0;padding: 20px 0;" : ""}>
                <p class="message">
                    {#if isSearching}
                        <span class="hint"><T id="show.{active === 'all' ? 'nothing_matches' : 'nothing_in_category'}" /></span>
                        <span class="newName">{newName}</span>
                    {:else}
                        <span class="hint"><T id="show.library_empty" /></span>
                    {/if}
                </p>
                <div id="newItemButtons">
                    <NewItemButtons name={newName} />
                </div>
            </Center>
            <AlsoFound room />
        {:else if isSearching}
            <Center size={1.2} style="height: auto;flex-shrink: 0;padding: 20px 0;" faded><T id="empty.search" /></Center>
            <AlsoFound room />
        {:else}
            <Center size={1.2} faded><T id="empty.shows" /></Center>
        {/if}
    </div>
</Autoscroll>

{#if showWithNonExistentCategory}
    <FloatingInputs side="left" onlyOne>
        <MaterialButton on:click={createNonExistentCategories}>
            <Icon id="autofill" gradient />
            <T id="category.create_nonexistent" />
        </MaterialButton>
    </FloatingInputs>
{:else if active === "all" && !searchValue && filteredShows.length < 20}
    <FloatingInputs side="left" onlyOne>
        <MaterialButton variant="outlined" title="actions.import [Ctrl+I]" on:click={() => activePopup.set("import")}>
            <Icon id="import" />
            <T id="actions.import" />
        </MaterialButton>
    </FloatingInputs>
{/if}

{#if !showNewButtons}
    <FloatingInputs onlyOne gradient>
        <div role="none" class="overflow-interact" on:click={(e) => createShow(e, true)}>
            <MaterialButton id="newShowBtn" icon="add" class="context #drawer_new_show" title="tooltip.show [Ctrl+N]" disabled={readOnly} on:click={createShow} white>
                {#if !$labelsDisabled}<T id="popup.show" />{/if}
            </MaterialButton>
        </div>
    </FloatingInputs>
{/if}

<style>
    .column {
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        background-color: var(--primary-darker);
        height: 100%;

        --number-width: 100px;
        --modified-width: 120px;
    }

    /* room for the plus button after the date */
    .column.canAddToService {
        --modified-width: 150px;
    }
    .column.canAddToService :global(.item .date) {
        padding-inline-end: 34px;
    }

    .item {
        position: relative;
    }

    .message {
        font-size: 1.2em;
        padding: 0 10px;
        white-space: normal;
    }
    .hint {
        opacity: 0.6;
    }
    .newName {
        color: var(--secondary);
        font-weight: bold;
    }

    .warning {
        display: flex;
        justify-content: space-between;
        background-color: var(--primary-darkest);
    }

    .column :global(svelte-virtual-list-viewport) {
        padding-bottom: 60px;
    }

    /* THIS don't work with virtual list */
    /* .column :global(svelte-virtual-list-contents:nth-child(even) button) {
        background-color: var(--primary-darkest);
    } */

    .found-header {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        height: 24px;
        padding: 0 12px;
        font-size: 0.9em;
        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }

    /* SORT HEADER */

    .sort-header {
        display: flex;
        height: 28px;
        border-radius: 4px;
        background-color: var(--primary-darker);
        /* box-shadow: 0 3px 8px rgb(0 0 0 / 0.2); */
        border-bottom: 1px solid var(--primary-lighter);
    }

    .sort-header :global(button) {
        font-size: 0.72em;
        opacity: 0.7;
    }
    .sort-header :global(button:not(:last-child)) {
        border-right: 1px solid var(--primary-lighter) !important;
    }
    .sort-header :global(button.isActive) {
        background-color: var(--primary-darkest) !important;
        border-bottom: 0 !important;
    }

    .sort-indicator {
        font-size: 0.85rem;
        line-height: 1;
        position: absolute;
        top: 0;
        left: 50%;
        transform: translate(-50%, -38%);
        opacity: 0.7;
    }
</style>
