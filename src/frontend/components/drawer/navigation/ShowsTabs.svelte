<script lang="ts">
    import type { ShowList } from "../../../../types/Show"
    import { activeProfile, categories, drawerTabsData, labelsDisabled, shows, special } from "../../../stores"
    import { hasNewerUpdate } from "../../../utils/common"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortObject } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getCounts, getItems, getKindIcon, getOwnCategories, type ItemCounts } from "../../library/kinds"
    import { createOwnCategory } from "../../library/moveItems"
    import { getOpenCategory, getOpenKind } from "../../library/openKind"
    import NavigationSections from "./NavigationSections.svelte"

    $: profile = $activeProfile ? getAccess("shows") : {}
    $: readOnly = profile.global === "read"

    $: openKind = getOpenKind($special)
    $: activeSubTab = getOpenCategory($special, $drawerTabsData.shows?.activeSubTab, $categories)

    let currentShows: ShowList[] = []
    $: if ($shows) updateShows()
    async function updateShows() {
        if (await hasNewerUpdate("SHOWS_TABS", 200)) return
        currentShows = keysToID($shows)
    }

    // only the categories and counts of the open kind
    $: categoriesList = getOwnCategories(openKind, $categories, currentShows)
    $: unarchivedCategoriesList = categoriesList.filter((a) => !a.isArchive && profile[a.id] !== "none")
    $: archivedCategoriesList = categoriesList.filter((a) => a.isArchive)

    $: allVisibleShows = currentShows.filter((a) => a && !a.private && profile[a.category || ""] !== "none")
    $: counts = getCounts(getItems(openKind, allVisibleShows, $categories), $categories)

    let sections: any[] = []
    $: sections = [
        [
            { id: "all", label: "category.all", icon: "all", count: counts.all },
            // { id: "number", label: "meta.number", icon: "number", count: songNumberShowsLength, hidden: !songNumberShowsLength },
            // { id: "locked", label: "output.state_locked", icon: "locked", count: lockedShowsLength, hidden: !lockedShowsLength },
            { id: "unlabeled", label: "category.unlabeled", icon: "noIcon", count: counts.unlabeled, hidden: !counts.unlabeled && activeSubTab !== "unlabeled" } // , boxedIcon: true
        ],
        [{ id: "TITLE", label: "guide_title.categories" }, ...convertToButton(unarchivedCategoriesList, counts), ...(archivedCategoriesList.length ? [{ id: "SEPARATOR", label: "actions.archive_title" }, ...convertToButton(archivedCategoriesList, counts)] : [])]
    ]

    function convertToButton(categories: any[], counts: ItemCounts) {
        return sortObject(categories, "name").map((a: any) => {
            const action = a.action
            const template = a.template
            const metadata = a.metadata?.display
            const count = counts.categories[a.id] || 0
            const readOnly = profile.global === "read" || profile[a.id] === "read"
            return { id: a.id, label: a.name, icon: getKindIcon(a.icon, a.kind), action, template, metadata, count, readOnly, customIcon: true, boxedIcon: true }
        })
    }

    function newCategory() {
        createOwnCategory(openKind)
    }

    function updateName(e: any) {
        const { id, value } = e.detail
        categories.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }
</script>

<NavigationSections {sections} active={activeSubTab} on:rename={updateName}>
    <div slot="section_1" style="padding: 8px;{categoriesList.length ? 'padding-top: 12px;' : ''}">
        <MaterialButton style="width: 100%;" title="new.category" variant="outlined" disabled={readOnly} on:click={newCategory} small>
            <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
            {#if !$labelsDisabled}<T id="new.category" />{/if}
        </MaterialButton>
    </div>
</NavigationSections>
