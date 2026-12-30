<script lang="ts">
    import { onDestroy } from "svelte"
    import { activePopup, activeStyle, dictionary, drawerTabsData, mediaOptions, outputs, popupData, scriptures, styles, templateCategories, templates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import { formatSearch } from "../../../utils/search"
    import Card from "../../drawer/Card.svelte"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import { getResolution } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import Center from "../../system/Center.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import { registerPopupSubmit } from "../../../utils/popup"
    import { customIconsColors } from "../../../values/customIcons"
    import { getFirstFolder, getFolderTemplates, getListedTemplates, getTemplateFolders, searchTemplates, trimScriptureTemplates, type ListedTemplate } from "./templateFolders"

    registerPopupSubmit(() => {
        if (!isSearching || !templatesList.length) return
        selectTemplate(templatesList[0], true)
    })

    let revert = $popupData.revert
    let allowEmpty = !!$popupData.allowEmpty

    $: active = $popupData.active || ""

    // multiple types (scripture)
    const id = $popupData.id || ""
    let types: { value: string; label: string }[] = []
    let values: { value: string; label: string }[] = []
    if (id === "scripture") {
        const scriptureTemplateTypes = Object.values($scriptures).find((a) => a.collection)
            ? [
                  { value: "", label: translateText("example.default (1)") },
                  { value: "_2", label: "2" },
                  { value: "_3", label: "3" },
                  { value: "_4", label: "4" }
              ]
            : []

        const currentStyle = $styles[$activeStyle]

        types = scriptureTemplateTypes
        values = scriptureTemplateTypes.map((a) => currentStyle?.["templateScripture" + a.value] || "")
    }

    let selectedType = types[0]?.value || ""

    $: customTypes = types.length > 1
    $: value = customTypes ? values[types.findIndex((a) => a.value === selectedType)] || "" : active

    // TEMPLATES

    const profile = getAccess("templates")
    $: listed = getListedTemplates($templates, profile, $popupData.hideIds || [])
    $: allTemplates = [$drawerTabsData, $scriptures] && trimByBibles(listed, selectedType)

    function trimByBibles(list: ListedTemplate[], type: string) {
        if (id === "scripture") return trimScriptureTemplates(list, type)
        if (id !== "scripture_drawer") return list

        const openedBible = $scriptures[$drawerTabsData.scripture?.activeSubTab || ""]
        if (!openedBible) return list
        const count = openedBible.collection?.versions?.length || 1
        return trimScriptureTemplates(list, count > 1 ? `_${count}` : "")
    }

    // FOLDERS

    $: folders = getTemplateFolders(allTemplates, $templateCategories, profile)
    $: sections = [
        { title: "", folders: [folders.all, ...(folders.unlabeled.count ? [folders.unlabeled] : [])] },
        { title: "guide_title.categories", folders: folders.own },
        { title: "actions.archive_title", folders: folders.archived }
    ].filter((a) => a.folders.length)

    let chosenFolder = getFirstFolder({ id, kind: $popupData.kind, active: $popupData.active }, trimByBibles(getListedTemplates($templates, profile, $popupData.hideIds || []), selectedType), $templateCategories)
    // it can be removed while the window is open
    $: folderId = sections.some((a) => a.folders.some((folder) => folder.id === chosenFolder)) ? chosenFolder : "all"

    function openFolder(newId: string) {
        searchValue = ""
        chosenFolder = newId
    }

    // SEARCH

    let searchValue = ""
    $: isSearching = !!formatSearch(searchValue).trim()
    $: templatesList = isSearching ? searchTemplates(allTemplates, searchValue) : getFolderTemplates(allTemplates, folderId, $templateCategories)
    $: hasEmpty = allowEmpty || (customTypes && selectedType !== types[0]?.value)

    let listElem: HTMLElement | undefined
    $: scrollToTop(folderId, searchValue, selectedType)
    function scrollToTop(..._changed: string[]) {
        if (listElem) listElem.scrollTop = 0
    }

    function selectTemplate(template: any, keyboard = false) {
        let previousValue = value
        // update before closing
        value = template.id

        setTimeout(() => {
            if ($popupData.trigger) {
                if (selectedType) $popupData.trigger({ value, type: selectedType })
                else $popupData.trigger(value)
            }

            if ($popupData.doubleClick && !keyboard && previousValue !== template.id) return

            if (!revert) setTimeout(() => popupData.set({}), 500) // revert after closing
            activePopup.set(revert || null)
        })
    }

    let resolution = getResolution(null, { $outputs, $styles })

    // the folders take the place of one card
    $: cardWidth = 100 / Math.max(2, $mediaOptions.columns - 1)

    // lazy loader
    let lazyLoader = 0
    let timeout: NodeJS.Timeout | null = null
    let loaded = false

    onDestroy(() => {
        if (timeout) clearTimeout(timeout)
    })

    $: if (searchValue !== undefined || selectedType || folderId) {
        loaded = false
        lazyLoader = 0
    }

    $: if (!loaded && templatesList?.length) {
        if (lazyLoader >= templatesList.length) {
            loaded = true
        } else {
            if (timeout) clearTimeout(timeout)
            timeout = setTimeout(
                () => {
                    const batch = lazyLoader === 0 ? 4 : Math.min(32, lazyLoader * 2)
                    lazyLoader += batch
                },
                lazyLoader === 0 ? 60 : 30
            )
        }
    }
</script>

{#if revert}
    <MaterialButton class="popup-back" icon="back" iconSize={1.3} title="actions.back" on:click={() => activePopup.set(revert)} />
{/if}

<div class="window">
    <MaterialTextInput label="main.search" value={searchValue} on:input={(e) => (searchValue = e.detail || "")} autofocus />

    {#if customTypes}
        <MaterialDropdown label="scripture.translations" options={types} value={selectedType} on:change={(e) => (selectedType = e.detail)} />
    {/if}

    <div class="content">
        <div class="folders">
            {#each sections as section}
                <div class="section">
                    {#if section.title}<div class="title">{translateText(section.title, $dictionary)}</div>{/if}
                    {#each section.folders as folder (folder.id)}
                        {@const name = translateText(folder.label, $dictionary) || translateText("main.unnamed", $dictionary)}
                        <MaterialButton style="width: 100%;font-weight: normal;padding: 0.2em {folder.isOwn ? 0.64 : 0.8}em;" title={name} isActive={!isSearching && folder.id === folderId} on:click={() => openFolder(folder.id)} tab>
                            <span class="folder">
                                <Icon id={folder.icon} color={folder.isOwn ? customIconsColors[folder.icon] || "" : ""} custom={folder.isOwn} boxed={folder.isOwn} white />
                                <span class="name">{name}</span>
                            </span>
                            <span class="count">{folder.count}</span>
                        </MaterialButton>
                    {/each}
                </div>
            {/each}
        </div>

        <div class="list" bind:this={listElem}>
            {#if templatesList.length || (hasEmpty && !isSearching)}
                <div class="grid">
                    {#if hasEmpty}
                        <Card width={cardWidth} active={!value} label={translateText(allowEmpty ? "main.none" : "example.default")} icon="templates" {resolution} on:click={() => selectTemplate("")}>
                            <Center faded>
                                <Icon id="close" size={2} white />
                            </Center>
                        </Card>
                    {/if}

                    {#each templatesList as template, i (template.id)}
                        <Card width={cardWidth} preview={isSearching && i === 0} active={value === template.id} label={template.name} color={template.color} {resolution} on:click={() => selectTemplate(template)}>
                            {#if loaded || i < lazyLoader}
                                <TemplateSlide templateId={template.id} {template} preview />
                            {/if}
                        </Card>
                    {/each}
                </div>
            {:else}
                <Center size={1.2} faded style="height: 100px;padding-top: 20px;">
                    <T id={isSearching ? "empty.search" : "empty.general"} />
                </Center>
            {/if}
        </div>
    </div>
</div>

<style>
    /* one size for every folder, that fits in the pop-up without a second scroll bar */
    .window {
        display: flex;
        flex-direction: column;
        width: max(calc(100vw - (var(--navigation-width) + 20px) * 2), min(720px, calc(100vw - 90px)));
        height: min(630px, calc(100vh - 142px - var(--top-height, 0px)));
    }

    .content {
        display: flex;
        flex: 1;
        gap: 14px;
        min-height: 0;
        margin-top: 10px;
    }

    .folders {
        display: flex;
        flex-direction: column;
        flex: 0 0 210px;
        gap: 5px;
        overflow: hidden auto;
    }
    .section {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        overflow: hidden;

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-inline-start-width: 0;
        border-start-end-radius: 10px;
        border-end-end-radius: 10px;
    }
    .title {
        padding: 4px 14px;
        font-size: 0.8rem;
        font-weight: 500;
        background: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
        opacity: 0.8;
    }
    .folder {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
    }
    .name {
        margin: 5px 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .count {
        font-size: 0.8em;
        opacity: 0.5;
    }

    .list {
        flex: 1;
        min-width: 0;
        overflow-y: auto;
    }
    .grid {
        display: flex;
        flex-wrap: wrap;
        padding: 2px;
        place-content: flex-start;
    }
</style>
