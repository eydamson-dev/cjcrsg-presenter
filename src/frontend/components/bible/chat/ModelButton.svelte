<script lang="ts">
    import { get } from "svelte/store"
    import type { AIProviderId, ModelOption } from "../../../../types/ai/Ai"
    import type { LlmSettings } from "../../../../types/ai/AiSettings"
    import { Main } from "../../../../types/IPC/Main"
    import { llmSession } from "../../../ai/llm/llmSession"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, ai, saved } from "../../../stores"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { chatFieldWanted, modelLists, readModels } from "./bibleChats"
    import { chosenModel, listKey, withModel } from "./connectAi"
    import ModelList from "./ModelList.svelte"

    export let isOpen = false
    export let maxHeight = 0
    /** Only the list, when the button is not shown. */
    export let hideButton = false

    $: llm = $ai.llm || {}
    $: providerId = llm.provider as AIProviderId
    $: models = $modelLists[listKey(llm)] || []
    $: current = chosenModel(llm, models)
    $: long = !!llm.thinkLonger && !!llm.effort?.long

    let loading = false
    let failed = false

    $: if (isOpen) load()
    async function load() {
        const settings = get(ai).llm || {}
        failed = false
        const reading = readModels(settings)
        // a kept list is there by now
        loading = !get(modelLists)[listKey(settings)]
        const list = await reading
        loading = false
        failed = !list.length

        // connected before the app knew how much a model can think: "Fast" should be what is asked
        const now = get(ai).llm || {}
        const found = list.find((a) => a.id === now.model)
        if (now.provider === "opencode" && !now.effort && found?.effort) save(withModel(now, found))
    }

    function save(settings: LlmSettings) {
        const wasSaved = get(saved)
        ai.update((a) => ({ ...a, llm: settings }))
        sendMain(Main.SET_STORE_VALUE, { file: "SETTINGS", key: "ai", value: get(ai) })
        llmSession.refreshConfig()
        // it is stored now, and should not ask the user to save
        if (wasSaved) saved.set(true)
    }

    function close() {
        isOpen = false
        if (!hideButton) chatFieldWanted.set(true)
    }

    function choose({ detail: model }: CustomEvent<ModelOption>) {
        save(withModel(get(ai).llm || {}, model))
        close()
    }

    function setLevel({ detail: thinkLonger }: CustomEvent<boolean>) {
        save({ ...withModel(get(ai).llm || {}, current), thinkLonger })
    }

    function openSettings() {
        isOpen = false
        activePopup.set("connect_ai")
    }

    let elem: HTMLDivElement | undefined
    function clickOutside(e: MouseEvent) {
        if (isOpen && !elem?.contains(e.target as Node)) isOpen = false
    }
</script>

<svelte:window on:mousedown|capture={clickOutside} />

<div class="modelChoice" bind:this={elem}>
    {#if isOpen}
        <ModelList popover {providerId} {models} chosen={current} {loading} {failed} thinkLonger={!!llm.thinkLonger} {maxHeight} on:choose={choose} on:level={setLevel} on:retry={load} on:settings={openSettings} on:close={close} />
    {/if}

    {#if !hideButton}
        <MaterialButton variant="outlined" title="bible.model_choose" style="max-width: 100%;border-radius: 20px;padding: 4px 8px 4px 12px;gap: 6px;font-size: 0.85em;font-weight: normal;" on:click={() => (isOpen = !isOpen)}>
            <Icon id={long ? "think" : "bolt"} color={long ? "#f48fd0" : "#ffd166"} white />
            <span class="name">{current.name}</span>
            <Icon id="arrow_down" size={1.1} white />
        </MaterialButton>
    {/if}
</div>

<style>
    .modelChoice {
        display: flex;
        min-width: 0;
        max-width: 100%;
        margin-inline-start: auto;
    }
    .name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
