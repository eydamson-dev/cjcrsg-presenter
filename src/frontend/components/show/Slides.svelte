<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { activeEdit, activeFocus, activePage, activePopup, alertMessage, cachedShowsData, focusMode, groups, lessonsLoaded, notFound, outputs, outputSlideCache, showsCache, slidesOptions, special } from "../../stores"
    import { hasNewerUpdate, wait } from "../../utils/common"
    import { getAccess } from "../../utils/profile"
    import { videoExtensions } from "../../values/extensions"
    import { loadCustomFonts } from "../helpers/fonts"
    import { history } from "../helpers/history"
    import { encodeFilePath, getExtension } from "../helpers/media"
    import { getActiveOutputs } from "../helpers/output"
    import { getCachedShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Loader from "../main/Loader.svelte"
    import { getLiveSlides } from "../present/liveSlides"
    import { playSlide } from "../present/playSlide"
    import SkeletonSlide from "../slide/SkeletonSlide.svelte"
    import Slide from "../slide/Slide.svelte"
    import Autoscroll from "../system/Autoscroll.svelte"
    import Center from "../system/Center.svelte"
    import DropArea from "../system/DropArea.svelte"
    import { applyShowTemplate, capitalizeWords, fixBrokenMedia, getTemplateSignature } from "./prepareShow"
    import ShowHeader from "./ShowHeader.svelte"

    export let showId: string
    export let layout = ""
    export let projectIndex = -1

    $: currentShow = $showsCache[showId]
    $: activeLayout = layout || $showsCache[showId]?.settings?.activeLayout
    $: layoutSlides = currentShow ? getCachedShow(showId, activeLayout, $cachedShowsData)?.layout || [] : []

    let hasMounted = false
    let isDestroyed = false
    onMount(() => {
        // don't double render all slides on first load because of cachedShowsData update
        setTimeout(() => (hasMounted = true), 80)

        // custom fonts
        loadCustomFonts(currentShow?.settings?.customFonts || [])
    })

    onDestroy(() => {
        isDestroyed = true
        if (timeout && typeof timeout !== "boolean") clearTimeout(timeout)
        if (loadingTimeout) clearTimeout(loadingTimeout)
        if (lessonsTimeout) clearTimeout(lessonsTimeout)
        if (nextScrollTimeout) clearTimeout(nextScrollTimeout)
    })

    // fix broken media
    $: if (showId) fixBrokenMedia(showId)

    let shouldSkipSmooth = 0
    $: if (showId) {
        offset = 0
        shouldSkipSmooth++
    }

    let scrollElem: HTMLElement | undefined
    let offset = -1
    $: setTimeout(() => updateOffset({ $outputs, showId }))
    async function updateOffset(_updater: any) {
        if (!scrollElem) return
        if (await hasNewerUpdate("SHOWS_SCROLL_OFFSET", 10)) return

        let output = $outputs[activeOutputs[0]]
        if (output?.out?.slide && showId === output.out.slide.id && activeLayout === output.out.slide.layout) {
            let columns = mode === "grid" || mode === "grouped" ? ($slidesOptions.columns > 2 ? $slidesOptions.columns : 0) : 1
            let index = Math.max(0, (output.out.slide.index || 0) - columns)
            const slideElems = scrollElem?.querySelectorAll(".grid > .main")
            offset = ((slideElems?.[index] as HTMLElement)?.offsetTop || 5) - 5
        }
    }

    let nextScrollTimeout: NodeJS.Timeout | null = null
    let disableAutoScroll = false
    function slideClick(e: any, index: number) {
        if (!playSlide(e, showId, activeLayout, index)) return

        // set to active in focus mode
        if ($focusMode) {
            activeFocus.set({ id: showId, index: projectIndex, type: "show" })
            return
        }

        // don't auto scroll if clicking with mouse!
        disableAutoScroll = true
        if (nextScrollTimeout) return
        nextScrollTimeout = setTimeout(() => {
            nextScrollTimeout = null
            disableAutoScroll = false
        }, 500)
    }

    // disable slides that is after end (only visual)
    let endIndex: null | number = null
    $: {
        if (layoutSlides.length) {
            let index = layoutSlides.findIndex((a) => a.end === true && a.disabled !== true)
            if (index >= 0) endIndex = index
            else endIndex = null
        } else endIndex = null
    }

    $: gridMode = mode === "grid" || mode === "simple" || mode === "groups" || mode === "grouped"

    // apply any group templates whenever a new slide group is added/updated
    let previousTemplateSignature = ""
    $: if (showId && loaded) {
        const templateSignature = getTemplateSignature(currentShow, layoutSlides, $groups)
        if (templateSignature && templateSignature !== previousTemplateSignature) setTimeout(updateTemplate, 100)
        previousTemplateSignature = templateSignature
    }

    // update show by its template
    $: if (showId && loaded) setTimeout(updateTemplate, 100)
    function updateTemplate() {
        if (loaded) applyShowTemplate(currentShow)
    }

    $: if (showId && $special.capitalize_words) capitalizeShowWords()
    function capitalizeShowWords() {
        if (!isDestroyed) capitalizeWords(showId, $special.capitalize_words)
    }

    let altTimeout: NodeJS.Timeout | null = null
    let altTemp = false
    let altKeyPressed = false
    function keydown(e: KeyboardEvent) {
        if (!e.altKey && altTimeout) clearTimeout(altTimeout)

        if (e.altKey) {
            if (altTemp) return
            altTemp = true
            // e.preventDefault()

            // only activate alt preview hide after a little time (still works instantly)
            altTimeout = setTimeout(() => {
                if (altTemp && document.hasFocus()) altKeyPressed = true
            }, 300)
        }
    }
    function keyup(e) {
        if (e.altKey) return

        altTemp = false
        altKeyPressed = false
    }
    function blurred() {
        altTemp = false
        altKeyPressed = false
    }

    $: activeOutputs = getActiveOutputs($outputs, false, true)

    $: activeSlides = getLiveSlides(activeOutputs, { outputs: $outputs, cleared: $outputSlideCache }, { showId, layoutId: activeLayout, projectIndex })

    let profile = getAccess("shows")
    $: isLocked = currentShow?.locked || profile.global === "read" || profile[currentShow?.category || ""] === "read"

    function createSlide() {
        if (isLocked) return

        history({ id: "SLIDES" })
        activeEdit.set({ type: "show", slide: 0, items: [] })
        activePage.set("edit")
    }

    // lazy loader

    let lazyLoader = 1
    let timeout: NodeJS.Timeout | true | null = null
    let loaded = false

    // reset loading when changing view modes
    $: if (showId || activeLayout) loaded = false

    $: if (!loaded && !lazyLoading && layoutSlides?.length) {
        lazyLoading = true
        lazyLoader = 0
        startLazyLoader()
    }

    $: isLessons = currentShow?.reference?.type === "lessons"
    // let showLessonsAlert: boolean = false
    let lessonsFailed = 0
    // let currentTries: number = 0
    let lessonsTimeout: NodeJS.Timeout | null = null

    $: if (isLessons && $lessonsLoaded) startLazyLoader()

    let lazyLoading = false
    function startLazyLoader() {
        if (isDestroyed || !layoutSlides || timeout) return

        if (lazyLoader >= layoutSlides.length) {
            loaded = true
            lazyLoading = false

            return
        }

        // check that media has loaded
        if (isLessons) {
            timeout = true
            if (lessonsTimeout) clearTimeout(lessonsTimeout)

            let count = $lessonsLoaded[showId]
            if (count === undefined) {
                lessonsTimeout = setTimeout(async () => {
                    // might already be done (check first slide)
                    let mediaId = layoutSlides[lazyLoader]?.background
                    let mediaPath = currentShow.media?.[mediaId]?.path || ""
                    let exists = await checkImage(mediaPath)

                    if (exists) {
                        // it exists before it's fully downloaded
                        if (lazyLoader > 0) await wait(1000)

                        lazyLoader = layoutSlides.length
                        loaded = true
                        lazyLoading = false

                        return
                    }

                    // could not load
                    lazyLoader++
                    lessonsFailed++
                    startLazyLoader()
                }, 800)

                timeout = null
                return
            }

            let downloaded = count.finished + count.failed

            // ensure media is loaded before initializing cache loading
            lazyLoader = downloaded
            lessonsFailed = count.failed

            if (downloaded < layoutSlides.length) {
                alertMessage.set(`Please wait! Downloading Lessons.church media ${downloaded + 1}/${layoutSlides.length} ...`)
                activePopup.set("alert")
            } else {
                if (lessonsFailed) alertMessage.set(`Something went wrong!<br>Could not get ${count.failed} files of total ${layoutSlides.length}!<br><br>The files might have expired, but you can try importing again`)
                else alertMessage.set(`Downloaded ${layoutSlides.length} files!`)
                activePopup.set("alert")

                loaded = true
                lazyLoading = false
                lessonsLoaded.set({})
            }

            timeout = null
            return
        }

        timeout = setTimeout(next, 50)

        function next() {
            if (isDestroyed) return

            // start small (e.g. 4) and double each step up to a max batch size of 32 (or 128 in focusMode)
            const currentBatch = lazyLoader === 0 ? 4 : Math.min($focusMode ? 128 : 32, lazyLoader * 2)
            lazyLoader += currentBatch
            if (timeout && typeof timeout !== "boolean") clearTimeout(timeout)
            timeout = null
            startLazyLoader()
        }
    }

    function checkImage(src: string) {
        let isVideo = videoExtensions.includes(getExtension(src))
        let media: HTMLImageElement | HTMLVideoElement = new Image()
        if (isVideo) media = document.createElement("video")

        return new Promise((resolve) => {
            let hasLoaded = false
            if (isVideo) media.onloadeddata = onLoaded
            else media.onload = onLoaded

            media.onerror = () => {
                if (hasLoaded) return
                resolve(false)
            }

            media.src = encodeFilePath(src)

            function onLoaded() {
                hasLoaded = true
                resolve(true)
            }
        })
    }

    let loading = false
    $: if (showId) startLoading()
    $: if ($notFound.show?.includes(showId)) loading = false
    let loadingTimeout: NodeJS.Timeout | null = null
    function startLoading() {
        loading = true
        if (loadingTimeout) clearTimeout(loadingTimeout)
        loadingTimeout = setTimeout(() => {
            loading = false
        }, 8000)
    }

    $: mode = isLessons ? "grid" : $slidesOptions.mode
</script>

<!-- TODO: tab enter not woring -->

<svelte:window on:keydown={keydown} on:keyup={keyup} on:mousedown={keyup} on:blur={blurred} />

<div class="main" class:padding={!$focusMode} style="display: contents;">
    <Autoscroll class={$focusMode || isLocked ? "" : "context #shows__close"} {offset} disabled={disableAutoScroll} {shouldSkipSmooth} bind:scrollElem style="display: flex;">
        <DropArea id="all_slides" selectChildren>
            <DropArea id="slides" hoverTimeout={0} selectChildren>
                {#if !$focusMode}
                    <ShowHeader {showId} hideOptions={!layoutSlides?.length} />
                {/if}

                {#if $showsCache[showId] === undefined}
                    <Center faded={!loading}>
                        {#if loading}
                            <Loader />
                        {:else}
                            <T id="error.no_show" />
                        {/if}
                    </Center>
                {:else}
                    <div class="grid" style={$focusMode ? "" : "padding-bottom: 60px;"}>
                        {#if layoutSlides.length}
                            {#each layoutSlides as slide, i}
                                {@const currentSlide = currentShow?.slides?.[slide.id] || (slide.id === "fake_empty" ? { group: null, color: null, settings: {}, notes: "", items: [] } : undefined)}

                                {#if mode === "grouped" && i > 0 && currentSlide?.group !== null}
                                    <div class="group-break" />
                                {/if}

                                {#if hasMounted && (loaded || i < lazyLoader)}
                                    {#if currentSlide && (mode === "grid" || mode === "groups" || mode === "grouped" || !slide.disabled) && (mode !== "groups" || currentSlide.group !== null || activeSlides[i] !== undefined)}
                                        <Slide {showId} slide={currentSlide} show={currentShow} {layoutSlides} layoutSlide={slide} index={i} color={slide.color} output={activeSlides[i]} active={activeSlides[i] !== undefined} {endIndex} list={!gridMode} columns={$slidesOptions.columns} icons {altKeyPressed} disableThumbnails={isLessons && !loaded} centerPreview on:click={(e) => slideClick(e, i)} />
                                    {/if}
                                {:else}
                                    <SkeletonSlide slide={currentSlide} index={i} color={slide.color} columns={$slidesOptions.columns} active={activeSlides[i] !== undefined} on:click={(e) => slideClick(e, i)} />
                                {/if}
                            {/each}
                        {:else if $focusMode}
                            <Center faded>
                                <T id="empty.slides" />
                            </Center>
                        {:else}
                            <Center absolute>
                                <span style="opacity: 0.5;font-size: 2em;margin-bottom: 10px;"><T id="empty.slides" /></span>

                                <MaterialButton variant="outlined" disabled={isLocked} icon="add" title="tooltip.project" style="justify-content: start;padding: 8px 14px;" on:click={createSlide}>
                                    <T id="new.slide" />
                                </MaterialButton>
                            </Center>
                        {/if}
                    </div>
                {/if}
            </DropArea>
        </DropArea>
    </Autoscroll>
</div>

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        padding: 5px;
    }

    .group-break {
        flex-basis: 100%;
        height: 0;
    }
</style>
