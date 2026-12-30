<script context="module" lang="ts">
    let apiLanguages: Promise<{ [sourceKey: string]: string }> | null = null
</script>

<script lang="ts">
    import { createEventDispatcher, onDestroy, onMount } from "svelte"
    import type { SelectIds } from "../../../types/Main"
    import { activePopup, activeRename, contextActive, dictionary, language, scriptures, selected } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { getApiBiblesList, loadJsonBible } from "../drawer/bible/scripture"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import HiddenInput from "../inputs/HiddenInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { getBibleGroups } from "./bibles"

    export let openId: string

    const dispatch = createEventDispatcher()
    const close = () => dispatch("close")
    const readOnly = getAccess("scripture").global === "read"

    let search = ""
    $: groups = getBibleGroups($scriptures, search, $language)
    $: canCombine = Object.values($scriptures).filter((a) => !a.collection).length > 1

    // the menus read the part before "___", as for the drawer tabs
    const getSelectId = (id: string) => `category_scripture___${id}` as SelectIds

    function choose(e: any, id: string) {
        if (e.detail.ctrl || e.detail.shift) return
        setDrawerTabData("scripture", id)
        close()
    }

    function toggleStar(id: string) {
        scriptures.update((a) => {
            a[id].favorite = !a[id].favorite
            return a
        })
    }

    function rename(id: string, value: string) {
        scriptures.update((a) => {
            a[id].customName = value
            return a
        })
    }

    function openPopup(id: "import_scripture" | "create_collection") {
        close()
        activePopup.set(id)
    }

    // LANGUAGES

    // kept with the Bible, so the headings are there without internet too
    onMount(findLanguages)
    async function findLanguages() {
        for (const [id, bible] of Object.entries($scriptures)) {
            if (bible.collection || bible.metadata?.language) continue

            try {
                const code = bible.api ? (await getApiLanguages())[bible.id || id] : (await loadJsonBible(id))?.data.metadata?.language
                if (typeof code !== "string" || !code) continue

                scriptures.update((a) => {
                    if (a[id]) a[id].metadata = { ...a[id].metadata, language: code }
                    return a
                })
            } catch (err) {
                console.error("Could not find the language of the Bible:", err)
            }
        }
    }

    function getApiLanguages() {
        apiLanguages ||= getApiBiblesList()
            .then((list) => Object.fromEntries(list.map((a) => [a.sourceKey, a.language])))
            .catch((err) => {
                apiLanguages = null
                throw err
            })
        return apiLanguages
    }

    // CLOSE

    function mousedown(e: MouseEvent) {
        if ($activePopup) return
        if (!(e.target as Element)?.closest?.(".allBibles, .allBiblesButton, .contextMenu, .popup")) close()
    }

    // before the shortcuts, or Esc would also clear the screen
    function keydown(e: KeyboardEvent) {
        if (e.key !== "Escape" || $activePopup || $contextActive) return
        e.preventDefault()
        e.stopPropagation()

        if ($activeRename) activeRename.set(null)
        else close()
    }

    onDestroy(() => {
        activeRename.set(null)
        // a right clicked Bible should not be deleted by a later key press
        if ($selected.id?.startsWith("category_scripture")) selected.set({ id: "scripture", data: [] })
    })
</script>

<svelte:window on:mousedown|capture={mousedown} on:keydown|capture={keydown} />

<div class="allBibles">
    <div class="find">
        <Icon id="search" white />
        <MaterialTextInput label="" placeholder={translateText("bible.find_bible", $dictionary)} value={search} on:input={(e) => (search = e.detail)} autofocus noLabel />
    </div>

    <div class="groups">
        {#each groups as group (group.id)}
            <p class="language">{translateText(group.name, $dictionary)}</p>

            {#each group.bibles as item (item.id)}
                <div class="item" class:isOpen={item.id === openId}>
                    <div class="choose">
                        <SelectElem style="width: 100%;" id={getSelectId(item.id)} data={item.id}>
                            <MaterialButton class="context #category_scripture_button" style="width: 100%;justify-content: flex-start;gap: 0;padding: 0 0 0 12px;height: 33px;font-weight: normal;" on:click={(e) => choose(e, item.id)}>
                                <!-- two together only have the one name -->
                                {#if item.shortName !== item.name}<span class="short">{item.shortName}</span>{/if}
                                <span class="full">
                                    <HiddenInput style="margin: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;" value={item.name} id="category_scripture_{item.id}" on:edit={(e) => rename(item.id, e.detail.value)} />
                                </span>
                            </MaterialButton>
                        </SelectElem>
                    </div>

                    <MaterialButton style="flex-shrink: 0;padding: 0 12px;height: 33px;" title="media.favourite" on:click={() => toggleStar(item.id)}>
                        <Icon id={item.favorite ? "star" : "star_outline"} size={1.1} color={item.favorite ? "#f3c33c" : ""} white />
                    </MaterialButton>
                </div>
            {/each}
        {:else}
            <p class="empty"><T id="empty.search" /></p>
        {/each}
    </div>

    <p class="hint"><T id="bible.star_hint" /></p>

    <div class="actions">
        <MaterialButton variant="outlined" icon="add" style="padding: 6px 12px;" disabled={readOnly} on:click={() => openPopup("import_scripture")} white>
            <T id="scripture.add_bible" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="scripture" style="padding: 6px 12px;" disabled={readOnly || !canCombine} on:click={() => openPopup("create_collection")} white>
            <T id="bible.show_two" />
        </MaterialButton>
    </div>
</div>

<style>
    /* over the page, below the row */
    .allBibles {
        position: absolute;
        top: 40px;
        inset-inline-end: 4px;
        z-index: 20;

        display: flex;
        flex-direction: column;
        width: 468px;
        max-width: calc(100% - 8px);
        max-height: calc(100% - 46px);

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        box-shadow: 0 6px 20px rgb(0 0 0 / 0.5);
    }

    .find {
        position: relative;
        display: flex;
        align-items: center;
        flex-shrink: 0;
        padding: 10px 10px 4px;
    }
    .find > :global(svg) {
        position: absolute;
        inset-inline-start: 21px;
        z-index: 2;
        opacity: 0.5;
    }
    .find :global(.textfield.noLabel .input) {
        padding-block: 0.5rem;
        padding-inline-start: 36px;
    }

    .groups {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
    }
    .language {
        padding: 7px 12px 2px;
        font-size: 0.8em;
        font-weight: bold;
        opacity: 0.6;
    }
    .empty {
        padding: 12px;
        opacity: 0.6;
    }

    .item {
        display: flex;
        align-items: center;
    }
    .item:hover {
        background-color: var(--hover);
    }
    .item.isOpen {
        background-color: var(--focus);
    }
    .choose {
        flex: 1;
        min-width: 0;
    }
    .short {
        flex-shrink: 0;
        width: 74px;
        padding-inline-end: 8px;

        font-weight: bold;
        text-align: start;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .full {
        flex: 1;
        min-width: 0;
        text-align: start;
    }

    .hint {
        flex-shrink: 0;
        padding: 8px 12px;
        font-size: 0.85em;
        white-space: normal;
        opacity: 0.6;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        flex-shrink: 0;
        gap: 8px;
        padding: 10px;
        border-top: 1px solid var(--primary-lighter);
    }
</style>
