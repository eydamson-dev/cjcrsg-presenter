<script lang="ts">
    import { onDestroy } from "svelte"
    import { activeShow, cachedShowsData, groups, notFound, showsCache, special } from "../../stores"
    import { loadCustomFonts } from "../helpers/fonts"
    import { getCachedShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import Loader from "../main/Loader.svelte"
    import { applyShowTemplate, capitalizeWords, fixBrokenMedia, getTemplateSignature } from "../show/prepareShow"
    import Center from "../system/Center.svelte"
    import { presentScreen } from "./presentScreen"
    import SlidesEditor from "./SlidesEditor.svelte"
    import SongEditor from "./SongEditor.svelte"

    // Edits the open song or presentation. Nothing here changes what is on screen, that is done in the right panel.

    $: showId = $activeShow?.id || ""
    $: currentShow = $showsCache[showId]
    $: isLoaded = !!currentShow

    $: if (isLoaded) prepare(showId)
    function prepare(id: string) {
        loadCustomFonts($showsCache[id]?.settings?.customFonts || [])
        fixBrokenMedia(id)
        if ($special.capitalize_words) capitalizeWords(id, $special.capitalize_words)
    }

    // update by the template when it's opened, and when slides or groups with another template are added
    $: layoutSlides = currentShow ? getCachedShow(showId, currentShow.settings?.activeLayout || "", $cachedShowsData)?.layout || [] : []
    $: if (isLoaded && layoutSlides.length) checkTemplate(showId, getTemplateSignature(currentShow, layoutSlides, $groups))

    let previousTemplate = ""
    let templateTimeout: NodeJS.Timeout | null = null
    function checkTemplate(id: string, signature: string) {
        const template = `${id}_${signature}`
        if (template === previousTemplate) return
        previousTemplate = template

        if (templateTimeout) clearTimeout(templateTimeout)
        templateTimeout = setTimeout(() => {
            if ($activeShow?.id === id) applyShowTemplate($showsCache[id])
        }, 100)
    }

    // show an error if it can't be loaded
    const LOAD_TIME = 8000
    let isMissing = false
    let loadTimeout: NodeJS.Timeout | null = null
    $: startLoading(showId, isLoaded)
    function startLoading(_id: string, loaded: boolean) {
        isMissing = false
        if (loadTimeout) clearTimeout(loadTimeout)
        if (!loaded) loadTimeout = setTimeout(() => (isMissing = true), LOAD_TIME)
    }

    onDestroy(() => {
        if (templateTimeout) clearTimeout(templateTimeout)
        if (loadTimeout) clearTimeout(loadTimeout)
    })
</script>

<div class="present">
    {#if $presentScreen === "song"}
        {#key showId}
            <SongEditor {showId} />
        {/key}
    {:else if $presentScreen === "slides"}
        {#key showId}
            <SlidesEditor {showId} />
        {/key}
    {:else if isMissing || $notFound.show?.includes(showId)}
        <Center faded><T id="error.no_show" /></Center>
    {:else}
        <Center><Loader /></Center>
    {/if}
</div>

<style>
    .present {
        height: 100%;
        min-height: 0;

        display: flex;
        flex-direction: column;
        overflow: hidden;

        background-color: var(--primary-darker);
    }
</style>
