<script lang="ts">
    import AiFloating from "./ai/components/floating/AiFloating.svelte"
    import { onDestroy } from "svelte"
    import { customActionActivation } from "./components/actions/actions"
    import DrawTabs from "./components/draw/DrawTabs.svelte"
    import { allToolsOpened, hasTextBar } from "./components/edit/editorPage"
    import EditorHeader from "./components/edit/EditorHeader.svelte"
    import ItemTextBar from "./components/edit/ItemTextBar.svelte"
    import Navigation from "./components/edit/Navigation.svelte"
    import LazyLoad from "./components/helpers/LazyLoad.svelte"
    import T from "./components/helpers/T.svelte"
    import MaterialButton from "./components/inputs/MaterialButton.svelte"
    import ChatWidget from "./components/chat/ChatWidget.svelte"
    import ProfileChangerMenu from "./components/main/ProfileChangerMenu.svelte"
    import Tipbar from "./components/main/Tipbar.svelte"
    import Top from "./components/main/Top.svelte"
    import Preview from "./components/output/preview/Preview.svelte"
    import LivePanel from "./components/present/LivePanel.svelte"
    import { hasColumns } from "./components/present/presentLayout"
    import { isShownAtOnce } from "./components/present/showItem"
    import ShowItemPanel from "./components/present/ShowItemPanel.svelte"
    import { detailsOpened, presentScreen } from "./components/present/presentScreen"
    import SettingsTabs from "./components/settings/SettingsTabs.svelte"
    import { startDrawerSpace } from "./components/service/drawerSpace"
    import PowerPointSlides from "./components/show/ppt/PowerPointSlides.svelte"
    import Projects from "./components/show/Projects.svelte"
    import Show from "./components/show/Show.svelte"
    import ShowTools from "./components/show/ShowTools.svelte"
    import StageLayouts from "./components/stage/StageLayouts.svelte"
    import Resizeable from "./components/system/Resizeable.svelte"
    import Timeline from "./components/timeline/Timeline.svelte"
    import { activeEdit, activePage, activeProfile, activeProject, activeShow, activeStage, ai, currentWindow, editMode, focusMode, loaded, openToolsTab, os, projectView, resized, showChangeProfileMenu, showsCache, special } from "./stores"
    import { DEFAULT_WIDTH } from "./utils/common"

    $: page = $activePage
    onDestroy(startDrawerSpace())
    // the same panel for everything on the Present and Bible pages, so it does not move when another item is opened
    $: isPresenting = (page === "show" || page === "bible") && !$focusMode
    // edit in the middle, and present on the right
    $: isCombined = $presentScreen !== "none"
    $: if (isCombined && ["groups", "metadata", "media"].includes($openToolsTab)) detailsOpened.set(true)
    $: closeDetails($activeShow?.id)
    const closeDetails = (_id: string | undefined) => detailsOpened.set(false)
    $: isWindows = !$currentWindow && $os.platform === "win32"

    let previousId = ""
    $: if ($activeShow?.id !== previousId) showOpened()
    function showOpened() {
        if (!$activeShow?.id || $activeShow?.type !== "show") return

        // allow show to actually open before triggering
        setTimeout(() => customActionActivation("show_opened"), 50)
        previousId = $activeShow?.id
    }

    let rightHeight = 0

    // also with nothing for the second column, so the outputs do not move when another item is opened
    $: canSwitchLayout = isPresenting
    $: isColumns = canSwitchLayout && $hasColumns
    const columnsWidth = Math.max(560, Math.min(800, Math.round(window.innerWidth * 0.44)))
    $: rightPanel = isColumns ? { id: "rightPanelColumns", defaultWidth: columnsWidth, maxWidth: 1100 } : isPresenting ? { id: "rightPanelPresent", defaultWidth: 400, maxWidth: 800 } : { id: "rightPanel", defaultWidth: DEFAULT_WIDTH, maxWidth: DEFAULT_WIDTH * 2.2 }
</script>

<div class="column">
    {#if !$focusMode}
        <Top {isWindows} />
    {/if}
    <div class="row" class:isPresenting class:hasColumns={isColumns}>
        <Resizeable id="leftPanel">
            <div class="left">
                {#if page === "show" || page === "bible"}
                    {#key $activeProfile}
                        <Projects />
                    {/key}
                {:else if page === "edit"}
                    <Navigation />
                {:else if page === "stage"}
                    <StageLayouts />
                {:else if page === "draw"}
                    <DrawTabs />
                {:else if page === "settings"}
                    <SettingsTabs />
                {/if}
            </div>
        </Resizeable>

        <div class="center" class:hasHeader={page === "edit" && !$focusMode}>
            {#if page === "show"}
                {#if $focusMode}
                    <LazyLoad component={() => import("./components/show/focus/FocusMode.svelte")} show={$focusMode} />
                {:else}
                    <Show />
                {/if}
            {:else if page === "edit"}
                {#if !$focusMode}
                    <EditorHeader />
                    {#if $hasTextBar}
                        <ItemTextBar />
                    {/if}
                {/if}
                <LazyLoad component={() => import("./components/edit/Editor.svelte")} show={page === "edit"} />
            {:else if page === "bible"}
                <LazyLoad component={() => import("./components/bible/BiblePage.svelte")} show={page === "bible"} />
            {:else if page === "draw"}
                <LazyLoad component={() => import("./components/draw/Slide.svelte")} show={page === "draw"} />
            {:else if page === "settings"}
                <LazyLoad component={() => import("./components/settings/Settings.svelte")} show={page === "settings"} />
            {:else if page === "stage"}
                <LazyLoad component={() => import("./components/stage/StageLayout.svelte")} show={page === "stage"} />
            {/if}
        </div>

        <Resizeable {...rightPanel} let:width side="right">
            <div class="right" class:row={!isPresenting && width > DEFAULT_WIDTH * 1.8} class:isColumns bind:clientHeight={rightHeight}>
                <Preview panelHeight={rightHeight} isColumn={isColumns} {canSwitchLayout} />
                {#if isCombined}
                    {#if $detailsOpened}
                        <ShowTools />
                    {:else}
                        <LivePanel />
                    {/if}
                {:else if page === "bible"}
                    <LazyLoad component={() => import("./components/bible/BibleLive.svelte")} show={page === "bible"} />
                {:else if page === "show" && !$focusMode && $activeShow?.type === "ppt" && $os.platform !== "darwin"}
                    <PowerPointSlides />
                {:else if page === "show" && !$focusMode && isShownAtOnce($activeShow)}
                    <ShowItemPanel />
                {:else if page === "show"}
                    {#if $activeShow && ($activeShow.type === "show" || $activeShow.type === undefined) && !$focusMode}
                        <ShowTools />
                    {/if}
                {:else if page === "edit"}
                    {#if $activeEdit.type === "media" || $activeEdit.type === "camera"}
                        <LazyLoad component={() => import("./components/edit/MediaTools.svelte")} show={$activeEdit.type === "media" || $activeEdit.type === "camera"} />
                    {:else if $activeEdit.type === "audio"}
                        <LazyLoad component={() => import("./components/edit/AudioTools.svelte")} show={$activeEdit.type === "audio"} />
                    {:else if $activeEdit.type === "effect"}
                        <LazyLoad component={() => import("./components/edit/EffectTools.svelte")} show={$activeEdit.type === "effect"} />
                    {:else if $activeEdit.type === "scene"}
                        <LazyLoad component={() => import("./components/edit/SceneTools.svelte")} show={$activeEdit.type === "scene"} />
                    {:else if $activeEdit.type === "overlay" || $activeEdit.type === "template" || $showsCache[$activeShow?.id || ""]}
                        {#if $focusMode || (($activeEdit.type || "show") === "show" && $editMode !== "default")}
                            <!-- show nothing -->
                        {:else if $hasTextBar && !$allToolsOpened}
                            <div class="allTools">
                                <MaterialButton id="allTools" variant="outlined" icon="options" on:click={() => allToolsOpened.set(true)}>
                                    <T id="present.all_tools" />
                                </MaterialButton>
                            </div>
                        {:else}
                            <LazyLoad component={() => import("./components/edit/EditTools.svelte")} show={!$focusMode} />
                        {/if}
                    {/if}
                {:else if page === "draw"}
                    <LazyLoad component={() => import("./components/draw/DrawSettings.svelte")} show={page === "draw"} />
                {:else if page === "stage" && $activeStage.id}
                    <LazyLoad component={() => import("./components/stage/StageTools.svelte")} show={page === "stage" && !!$activeStage.id} />
                {:else if page === "settings"}
                    <LazyLoad component={() => import("./components/settings/SettingsTools.svelte")} show={page === "settings"} />
                {/if}
            </div>
        </Resizeable>
    </div>

    {#if page === "show" && $special.projectTimelineActive && $activeProject && !$projectView}
        <Resizeable id="project_timeline" side="bottom" maxWidth={DEFAULT_WIDTH} minWidth={40}>
            {#key $activeProject}
                <Timeline type="project" isClosed={$resized.project_timeline <= 40} />
            {/key}
        </Resizeable>
    {/if}

    {#if $loaded && (page === "show" || page === "bible" || page === "edit")}
        <LazyLoad component={() => import("./components/drawer/Drawer.svelte")} show={$loaded && (page === "show" || page === "bible" || page === "edit")} />
    {/if}

    {#if $showChangeProfileMenu && $activeProfile !== null}
        <ProfileChangerMenu />
    {/if}

    <ChatWidget />
    {#if $ai.enabled}
        <AiFloating />
    {/if}

    <Tipbar />
</div>

<style>
    .column,
    .row {
        display: flex;
        justify-content: space-between;
        /* background: var(--primary-darker); */
    }

    .column {
        flex-direction: column;
        height: 100%;
    }

    .row {
        flex: 1;
        overflow: hidden;
    }

    .row.isPresenting > :global(#rightPanelColumns) {
        max-width: 50vw;
    }

    /* leave enough room for the editor in a small window */
    @media screen and (max-width: 1400px) {
        .row.hasColumns > :global(#leftPanel) {
            max-width: max(200px, 18vw) !important;
        }
    }
    @media screen and (max-width: 1150px) {
        .row.isPresenting > :global(#leftPanel) {
            max-width: 23vw;
        }
        .row.isPresenting > :global(#rightPanelPresent) {
            max-width: 33vw;
        }
        .row.isPresenting > :global(#rightPanelColumns) {
            max-width: 46vw;
        }
    }

    .center {
        position: relative;

        flex: 1;
        background-color: var(--primary-darker);
        overflow: auto;

        scroll-behavior: smooth;
    }
    .center.hasHeader {
        display: flex;
        flex-direction: column;
    }
    .center.hasHeader > :global(.editor) {
        flex: 1;
        min-height: 0;
    }

    .allTools {
        display: flex;
        flex-direction: column;
        padding: 10px;
    }

    .left,
    .right {
        position: relative;

        display: flex;
        flex-direction: column;
        flex: 1;
        justify-content: space-between;
        overflow: hidden;
    }
    .right.row {
        flex-direction: row-reverse;
    }

    /* the words or slides, and then the outputs */
    .right.isColumns {
        flex-direction: row-reverse;
    }
    .right.isColumns > :global(:not(#previewArea)) {
        flex: 1;
        min-width: 0;
        border-top: none;
    }

    .right :global(.border) {
        border-top: 2px solid var(--primary-lighter);
    }
    .right.row :global(.border) {
        border: none;
        border-inline-end: 2px solid var(--primary-lighter);
        min-width: 50%;
    }

    .right.row :global(.textfield .picker) {
        left: unset !important;
        right: 0;
    }
</style>
