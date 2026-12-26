<script lang="ts">
    import type { Item } from "../../../types/Show"
    import { activeEdit, activeShow, showsCache, templates } from "../../stores"
    import { mediaExtensions } from "../../values/extensions"
    import ItemsList from "../edit/tools/ItemsList.svelte"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getLayoutRef } from "../helpers/show"
    import MaterialFilePicker from "../inputs/MaterialFilePicker.svelte"
    import MaterialPopupButton from "../inputs/MaterialPopupButton.svelte"
    import ToolButtons from "./ToolButtons.svelte"

    // "edit/tools/SlideStyle" in one row. The color is not here, as it's in "Background".

    export let allSlideItems: Item[]

    $: show = $showsCache[$activeShow?.id || ""]
    $: slideId = show ? getLayoutRef($activeShow?.id, show)[$activeEdit.slide ?? -1]?.id : ""
    $: settings = show?.slides?.[slideId]?.settings || {}

    function update(key: "backgroundImage" | "template", value: string) {
        if (!slideId || (settings[key] || "") === (value || "")) return
        history({ id: "slideStyle", oldData: { style: clone(settings) }, newData: { style: { ...clone(settings), [key]: value } }, location: { page: "edit", show: $activeShow!, slide: slideId } })
    }

    let opened = ""
</script>

<div class="slideTools">
    <div class="field">
        <MaterialFilePicker label="edit.background_media" value={settings.backgroundImage} filter={{ name: "Media files", extensions: mediaExtensions }} on:change={(e) => update("backgroundImage", e.detail)} allowEmpty />
    </div>
    <div class="field">
        <MaterialPopupButton label="show.slide_template" value={settings.template} name={$templates[settings.template || ""]?.name} popupId="select_template" icon="templates" on:change={(e) => update("template", e.detail)} allowEmpty />
    </div>

    {#if allSlideItems.length}
        <ToolButtons buttons={[{ id: "items", name: "edit.arrange_items", icon: "rearrange", sections: [] }]} bind:opened />
        <div class="toolWindow items" hidden={!opened}>
            {#if opened}<ItemsList bind:allSlideItems />{/if}
        </div>
    {/if}
</div>

<style>
    .slideTools {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 10px;
    }
    .field {
        flex: 1;
        min-width: 150px;
    }

    .items {
        padding: 0 5px 5px;
    }
</style>
