<script lang="ts">
    import { actions, activeEdit, activePage, activePopup, activeProject, activeShow, autoOpenedTimeline, editingProjectTemplate, editMode, projects, projectTemplates, showNotesActive, showsCache, special } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { keysToID, sortByName } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getLayoutRef } from "../helpers/show"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { addLayout, setActiveLayout, toggleShowLock } from "../show/showOptions"
    import { detailsOpened } from "./presentScreen"

    export let showId: string
    export let isSong: boolean

    interface MenuItem {
        label: string
        /** already in the language of the user */
        name?: string
        icon: string
        active?: boolean
        disabled?: boolean
        click: () => void
    }

    $: currentShow = $showsCache[showId]
    const profile = getAccess("shows")
    $: isReadOnly = profile.global === "read" || profile[currentShow?.category || ""] === "read"
    $: isLocked = !!currentShow?.locked || isReadOnly
    $: reference = currentShow?.reference
    $: isEmpty = !Object.keys(currentShow?.slides || {}).length

    $: activeLayout = currentShow?.settings?.activeLayout || ""
    $: layouts = sortByName(keysToID(currentShow?.layouts || {}))

    function selectLayout(layoutId: string) {
        const store = $editingProjectTemplate ? projectTemplates : projects
        const projectId = $editingProjectTemplate || $activeProject
        const index = $activeShow?.index
        setActiveLayout(showId, layoutId, projectId && index !== undefined ? { store, projectId, index } : null)
    }

    function changeEditor() {
        const settings = { ...currentShow.settings, editor: isSong ? "slides" : "lyrics" }
        history({ id: "UPDATE", newData: { key: "settings", data: settings }, oldData: { id: showId }, location: { page: "show", id: "show_key" } })
    }

    function openEditPage() {
        const slide = $activeEdit.showId === showId ? $activeEdit.slide || 0 : 0
        activeEdit.set({ type: "show", slide: getLayoutRef(showId).length ? slide : null, items: [], showId })
        editMode.set("default")
        activePage.set("edit")
    }

    function toggleTimeline() {
        special.update((a) => ({ ...a, timelineActive: !a.timelineActive }))
        autoOpenedTimeline.set(false)
    }

    $: menu = [
        reference || isEmpty ? [] : [{ label: isSong ? "present.edit_as_slides" : "present.edit_as_lyrics", icon: isSong ? "slide" : "text", disabled: isLocked, click: changeEditor }],
        [...(layouts.length > 1 ? layouts.map(({ id, name }) => ({ label: "show.arrangement", name, icon: "slide", active: id === activeLayout, click: () => selectLayout(id) })) : []), ...(reference || isEmpty ? [] : [{ label: "show.new_arrangement", icon: "add", disabled: isLocked, click: () => addLayout() }])],
        [
            { label: "present.details", icon: "options", active: $detailsOpened, click: () => detailsOpened.set(!$detailsOpened) },
            { label: "tools.notes", icon: "notes", active: $showNotesActive, click: () => showNotesActive.set(!$showNotesActive) },
            { label: "timeline.toggle_timeline", icon: "timeline", active: !!$special.timelineActive, click: toggleTimeline }
        ],
        isEmpty
            ? []
            : [
                  { label: "popup.next_timer", icon: "clock", disabled: isLocked, click: () => activePopup.set("next_timer") },
                  { label: "popup.translate", icon: "translate", disabled: isLocked, click: () => activePopup.set("translate") },
                  ...(Object.keys($actions).length && !reference ? [{ label: "popup.custom_action", icon: "actions", disabled: isLocked, active: !!currentShow?.settings?.customAction, click: () => activePopup.set("custom_action") }] : []),
                  { label: "formats.template", icon: "templates", click: () => activePopup.set("template_info") }
              ],
        [
            { label: "context.lockForChanges", icon: "lock", active: !!currentShow?.locked, disabled: isReadOnly, click: () => toggleShowLock(showId) },
            { label: "present.all_tools", icon: "edit", click: openEditPage }
        ]
    ].filter((group) => group.length) as MenuItem[][]

    let isOpen = false
    let elem: HTMLElement | undefined
    function mousedown(e: MouseEvent) {
        if (isOpen && !elem?.contains(e.target as Node)) isOpen = false
    }
    function keydown(e: KeyboardEvent) {
        if (!isOpen || e.key !== "Escape") return
        // only close the menu, and don't clear what is on screen
        e.stopPropagation()
        e.preventDefault()
        isOpen = false
    }
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} />

<div class="menu" bind:this={elem}>
    <MaterialButton title="create_show.more_options" icon="more" isActive={isOpen} style="padding: 8px;" on:click={() => (isOpen = !isOpen)} />

    {#if isOpen && currentShow}
        <div class="items" role="none" on:click={() => (isOpen = false)}>
            {#each menu as group}
                <div class="group">
                    {#each group as item}
                        <MaterialButton style="width: 100%;justify-content: flex-start;gap: 10px;padding: 7px 12px;font-weight: normal;" disabled={item.disabled} on:click={item.click}>
                            <Icon id={item.icon} white={!item.active} />
                            <p>
                                {#if item.name !== undefined}{item.name || "—"}{:else}<T id={item.label} />{/if}
                            </p>
                            {#if item.active}<Icon id="check" size={0.8} white />{/if}
                        </MaterialButton>
                    {/each}
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .menu {
        position: relative;
    }

    .items {
        position: absolute;
        top: calc(100% + 4px);
        inset-inline-end: 0;
        z-index: 250;

        min-width: 230px;
        max-height: 70vh;
        overflow-y: auto;

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        box-shadow: 0 4px 14px rgb(0 0 0 / 0.4);
    }

    .group {
        padding: 4px 0;
    }
    .group + .group {
        border-top: 1px solid var(--primary-lighter);
    }

    p {
        flex: 1;
        text-align: start;
    }
</style>
