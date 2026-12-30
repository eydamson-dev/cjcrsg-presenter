<script lang="ts">
    import { drawerTabsData, labelsDisabled, templateCategories, templates } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { history } from "../../helpers/history"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getListedTemplates, getTemplateFolders, type TemplateFolder } from "../../main/popups/templateFolders"
    import NavigationSections from "./NavigationSections.svelte"

    const profile = getAccess("templates")
    $: readOnly = profile.global === "read"

    $: activeSubTab = $drawerTabsData.templates?.activeSubTab || ""

    $: folders = getTemplateFolders(getListedTemplates($templates, profile), $templateCategories, profile)

    let sections: any[] = []
    $: sections = [
        [folders.all, { ...folders.unlabeled, hidden: !folders.unlabeled.count && activeSubTab !== "unlabeled" }],
        [{ id: "TITLE", label: "guide_title.categories" }, ...folders.own.map(toButton), ...(folders.archived.length ? [{ id: "SEPARATOR", label: "actions.archive_title" }, ...folders.archived.map(toButton)] : [])]
    ]

    function toButton(folder: TemplateFolder) {
        return { ...folder, readOnly: readOnly || profile[folder.id] === "read", customIcon: true, boxedIcon: true }
    }

    function newCategory() {
        history({ id: "UPDATE", location: { page: "drawer", id: "category_templates" } })
    }

    function updateName(e: any) {
        const { id, value } = e.detail
        templateCategories.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }
</script>

<NavigationSections {sections} active={activeSubTab} on:rename={updateName}>
    <div slot="section_1" style="padding: 8px;{folders.own.length || folders.archived.length ? 'padding-top: 12px;' : ''}">
        <MaterialButton style="width: 100%;" title="new.category" variant="outlined" disabled={readOnly} on:click={newCategory} small>
            <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
            {#if !$labelsDisabled}<T id="new.category" />{/if}
        </MaterialButton>
    </div>
</NavigationSections>
