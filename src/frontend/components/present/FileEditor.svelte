<script lang="ts">
    import { onDestroy } from "svelte"
    import type { ProjectShowRef } from "../../../types/Projects"
    import type { TabsObj } from "../../../types/Tabs"
    import { activeProject, activeShow, dictionary, drawer, editingProjectTemplate, media, projects, projectTemplates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { mediaBoxes } from "../edit/values/media"
    import { clone } from "../helpers/array"
    import { deleteAction } from "../helpers/clipboard"
    import { history } from "../helpers/history"
    import { getExtension, getFileName, getMedia, getMediaLayerType, getMediaType, getVideoDuration, removeExtension } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import { changeCommon, type CommonChange } from "./commonTools"
    import CommonTools from "./CommonTools.svelte"
    import { FULL_BOX, joinFileBox, splitFileBox } from "./fileBox"
    import { setToolsHidden, toolsHidden } from "./foldedTools"
    import { changeKeys, getFileValues, getPlayingChange, getScreenPlaying, getSoftLoop, hasOwnPlayingRow, PITCHES, previewVideo, resetPlayingRow, SMOOTH_REPEATS, WITH_SONG, type FileChange } from "./fileTools"
    import { editMedia, editPlaying } from "./heldEdits"
    import PictureTools from "./PictureTools.svelte"
    import { litValue } from "./playingTools"
    import PlayingTools from "./PlayingTools.svelte"
    import SegmentedButtons from "./SegmentedButtons.svelte"
    import { toolWindow } from "./ToolColor.svelte"
    import ToolRow from "./ToolRow.svelte"
    import ToolSlider from "./ToolSlider.svelte"
    import ToolTabs from "./ToolTabs.svelte"

    // The tools of a picture or video in the service, above its large preview. A new one is made for another file.

    export let show: ProjectShowRef

    $: isVideo = show.type === "video"

    // a file that was moved is found again, and has its settings there
    let path = show.id
    let duration = 0
    loadFile()
    async function loadFile() {
        path = (await getMedia(show.id))?.path || show.id
        if (show.type !== "video") return
        const length = await getVideoDuration(path)
        duration = Number.isFinite(length) ? length : 0
    }

    $: project = $editingProjectTemplate ? $projectTemplates[$editingProjectTemplate] : $projects[$activeProject || ""]
    // none for a file that is opened from the Media tab
    $: serviceItem = project?.shows?.[show.index ?? -1]?.id === show.id ? project.shows[show.index!] : undefined

    $: file = $media[path] || {}
    $: values = getFileValues(file, serviceItem || show, getMediaLayerType(path, file))

    $: name = serviceItem?.name || show.name || getFileName(show.id)

    let activeTab = "file"
    let tabs: TabsObj = {}
    $: tabs = {
        file: { name: isVideo ? "items.video" : "drawer.picture", icon: "item" },
        common: { name: "present.common", icon: "item" }
    }

    function openTab(id: string) {
        activeTab = id
        // its button is in the other tab
        cropButton = null
    }

    // CHANGE

    function changeFile(changes: FileChange["file"]) {
        editMedia(path, (data) => changeKeys(data, changes))
    }

    function changeBox(change: CommonChange) {
        editMedia(path, (data) => changeKeys(data, splitFileBox(changeCommon(joinFileBox(data), change, FULL_BOX), data.filter)))
    }

    function change({ file: fileChanges, item }: FileChange) {
        if (Object.keys(fileChanges).length) changeFile(fileChanges)
        if (!Object.keys(item).length) return

        const next = { ...(serviceItem || show) }
        changeKeys(next, item)
        editPlaying(path, getScreenPlaying(next, getMediaLayerType(path, $media[path] || {}), item))

        if (serviceItem) {
            const store = $editingProjectTemplate ? projectTemplates : projects
            const projectId = $editingProjectTemplate || $activeProject || ""
            store.update((a) => {
                changeKeys(a[projectId].shows[show.index!], item)
                return a
            })
        }
        // the opened item has its own copy, which is what "Show on screen" reads
        activeShow.update((a) => {
            if (a) changeKeys(a, item)
            return a
        })
    }

    // another file in the same place
    function replaceFile(filePath: string) {
        const type = getMediaType(getExtension(filePath))
        const ref = { id: filePath, type }
        if (!serviceItem) return activeShow.set(ref)

        const items = clone(project.shows)
        items[show.index!] = ref
        const projectId = $editingProjectTemplate || $activeProject || ""
        history({ id: "UPDATE", newData: { key: "shows", data: items }, oldData: { id: projectId }, location: { page: "show", id: $editingProjectTemplate ? "project_template" : "project_ref" } })
        activeShow.set({ ...ref, index: show.index })
    }

    function remove() {
        if (serviceItem) deleteAction({ id: "show", data: [{ index: show.index }] })
    }

    // CROP

    // as many pixels as the Edit page has
    const cropInputs = (mediaBoxes.image?.sections.cropping.inputs || []).flat()
    let cropButton: HTMLElement | null = null
    // its button is in the tools
    $: if ($toolsHidden) cropButton = null

    function setCrop(side: string, value: number) {
        changeFile({ cropping: { ...file.cropping, [side]: value } })
    }

    // VIDEO

    $: pitches = PITCHES.map(({ value, label }) => ({ value, text: translateText(label, $dictionary) }))
    $: smoothRepeats = SMOOTH_REPEATS.map((value) => ({ value, text: value ? translateText("present.timer_seconds", $dictionary, [String(value)]) : translateText("present.sound_off", $dictionary) }))
    $: withSong = WITH_SONG.map(({ value, label }) => ({ value, text: translateText(label, $dictionary) }))
    $: litPitch = litValue(PITCHES, values.pitch)
    // in a short video, a longer one is cut to the same length
    $: litSmooth = SMOOTH_REPEATS.includes(values.softLoop) ? [values.softLoop] : SMOOTH_REPEATS.filter((seconds) => getSoftLoop(seconds, duration) === values.softLoop).slice(-1)

    onDestroy(() => (cropButton = null))
</script>

<!-- "editTools" keeps the item selected -->
<div class="fileEditor editTools">
    <div class="header">
        <span class="edit"><T id="menu.edit" /></span>
        <p class="fileName" data-title={name}>{name}</p>
    </div>

    <ToolTabs {tabs} active={activeTab} folded={$toolsHidden} on:press={(e) => openTab(e.detail)} on:fold={(e) => setToolsHidden(e.detail)} />

    {#if !$toolsHidden}
        <div class="scrollContent" style="--drawer: {$drawer.height}px;">
            {#if activeTab === "common"}
                <CommonTools style={joinFileBox(file)} opened={FULL_BOX} kind="file" playing={isVideo ? values.playing : null} on:change={(e) => changeBox(e.detail)} on:playing={(e) => change(getPlayingChange(e.detail))} />
            {:else}
                <PictureTools
                    kind={isVideo ? "video" : "picture"}
                    {path}
                    name={removeExtension(name)}
                    fit={values.fit}
                    filter={values.filter}
                    cropOpened={!!cropButton}
                    canRemove={!!serviceItem}
                    canCamera={false}
                    hasCrop={!isVideo}
                    hasBlend={false}
                    hasAuto
                    on:input={(e) => changeFile({ [e.detail.key]: e.detail.value })}
                    on:change={(e) => changeFile({ [e.detail.key]: e.detail.value })}
                    on:file={(e) => replaceFile(e.detail)}
                    on:remove={remove}
                    on:crop={(e) => (cropButton = cropButton ? null : e.detail)}
                >
                    <div class="choice" slot="beside">
                        <SegmentedButtons label="present.with_song" options={withSong} active={[values.withSong]} on:select={(e) => changeFile({ videoType: e.detail })} />
                    </div>

                    <svelte:fragment slot="playing">
                        {#if isVideo}
                            <PlayingTools values={values.playing} {path} isPlaying={!!$previewVideo?.isPlaying} canPlay={!!$previewVideo} canReset={hasOwnPlayingRow(file, serviceItem || show)} on:input={(e) => change(getPlayingChange(e.detail))} on:change={(e) => change(getPlayingChange(e.detail))} on:reset={() => change(resetPlayingRow())} on:play={() => $previewVideo?.toggle()} />

                            <ToolRow name="present.more_row">
                                <div class="choice">
                                    <SegmentedButtons label="media.pitch" options={pitches} active={litPitch} on:select={(e) => changeFile({ pitch: Number(e.detail) })} />
                                    {#if !litPitch.length}<b class="other">{values.pitch}</b>{/if}
                                </div>
                                <div class="choice">
                                    <SegmentedButtons label="present.smooth_repeat" options={smoothRepeats} active={litSmooth} on:select={(e) => changeFile({ softLoop: getSoftLoop(Number(e.detail), duration) })} />
                                    {#if !litSmooth.length}<b class="other">{values.softLoop}</b>{/if}
                                </div>
                            </ToolRow>
                        {/if}
                    </svelte:fragment>
                </PictureTools>
            {/if}
        </div>
    {/if}

    {#if cropButton}
        <div class="floatWindow" use:toolWindow={{ anchor: cropButton, close: () => (cropButton = null) }}>
            {#each cropInputs as input (input.id)}
                {@const side = input.id.split(".")[1]}
                {@const value = Number(file.cropping?.[side]) || 0}
                <ToolSlider label={input.values.label || ""} {value} min={0} max={Math.max(value, input.values.sliderValues?.max || 500)} on:input={(e) => setCrop(side, e.detail)} />
            {/each}
            <button type="button" class="reset" disabled={!Object.values(file.cropping || {}).some(Number)} on:click={() => changeFile({ cropping: undefined })}><T id="actions.reset" /></button>
        </div>
    {/if}
</div>

<style>
    .fileEditor {
        position: relative;
        z-index: 10;
        flex-shrink: 0;
        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .header {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 9px 14px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .edit {
        flex-shrink: 0;
        opacity: 0.75;
    }
    .fileName {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-weight: 600;
    }

    /* it scrolls, so the preview under it stays in view */
    .scrollContent {
        max-height: max(90px, calc(100vh - var(--drawer) - 320px));
        overflow: hidden auto;
    }

    .choice {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .choice :global(.control) {
        flex-direction: row;
        align-items: center;
        gap: 8px;
    }
    .choice :global(.control .label) {
        display: block;
    }
    .other {
        font-size: 0.8em;
    }

    .floatWindow {
        position: fixed;
        z-index: 20;
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: 240px;
        overflow: hidden auto;
        padding: 12px;

        background-color: var(--primary);
        border: 1px solid var(--secondary);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.6);
    }
    .reset {
        align-self: flex-start;
        font: inherit;
        font-size: 0.85em;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .reset:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
