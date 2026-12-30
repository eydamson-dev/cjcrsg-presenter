<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { get } from "svelte/store"
    import type { AIProviderId } from "../../../../types/ai/Ai"
    import { Main } from "../../../../types/IPC/Main"
    import { llmSession } from "../../../ai/llm/llmSession"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, ai, dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import Loader from "../../main/Loader.svelte"
    import { AI_CHOICES, failText, modelName, startModel } from "./connectAi"

    // the longest "Test and save" can take: OpenCode asks Go and then Zen
    const TEST_TIMEOUT = 130000

    const saved = { ...(get(ai).llm || {}) }
    const connected = AI_CHOICES.find((a) => a.id === saved.provider)?.id

    let providerId: AIProviderId = connected || "opencode"
    let address = saved.address || ""
    let key = "" // never leaves this window, except once to be tested and saved
    let pickedModel: string | null = null

    let hasSavedKey = false
    let models: { id: string; name: string }[] = []
    let loading = false
    let testing = false
    let problem = ""
    let zen = false

    const tidy = (text: string) => text.trim().replace(/\/+$/, "")
    // the saved model and key of "another AI" belong to its address
    $: sameAddress = providerId !== "custom" || tidy(address) === tidy(saved.address || "")
    $: showSaved = hasSavedKey && sameAddress && !key
    $: savedModel = providerId === connected && sameAddress ? saved.model || "" : ""
    $: model = pickedModel ?? (savedModel || startModel(providerId, models))
    $: listed = models.map((a) => ({ value: a.id, label: a.name }))
    $: modelOptions = !model || listed.some((a) => a.value === model) ? listed : [{ value: model, label: modelName(providerId, model) }, ...listed]

    // only the answer to the latest question counts
    let request = 0

    async function choose(id: AIProviderId) {
        providerId = id
        key = ""
        pickedModel = null
        hasSavedKey = false
        models = []
        loading = false
        problem = ""

        const current = ++request
        if (id !== "ollama") {
            const has = await requestMain(Main.AI_HAS_KEY, { providerId: id })
            if (current !== request) return
            hasSavedKey = !!has
        }
        loadModels()
    }

    async function loadModels() {
        const current = ++request
        const needsKey = providerId !== "ollama" && providerId !== "custom"
        if ((needsKey && !key.trim() && !hasSavedKey) || (providerId === "custom" && !address.trim())) {
            models = []
            loading = false
            return
        }

        loading = true
        const plan = providerId === "opencode" && connected === "opencode" ? saved.plan : undefined
        const result = await requestMain(Main.AI_LIST_MODELS, { providerId, key: key.trim(), address: address.trim(), plan })
        if (current !== request) return

        models = Array.isArray(result) ? result : []
        loading = false
    }

    function changeKey(value: string) {
        key = value
        problem = ""
        loadModels()
    }

    function changeAddress(value: string) {
        address = value
        pickedModel = null
        models = []
        problem = ""
        loadModels()
    }

    let closed = false
    async function testAndSave() {
        if (testing) return
        problem = ""
        if (providerId === "custom" && !model.trim()) {
            problem = address.trim() ? "bible.ai_type_model" : failText("address", providerId)
            return
        }

        testing = true
        const data = { providerId, model: model.trim(), address: providerId === "custom" ? address.trim() : undefined }
        const result = await requestMain(Main.AI_CONNECT, { ...data, key: key.trim() }, undefined, TEST_TIMEOUT)
        testing = false

        if (!result?.ok) {
            problem = failText(result && "reason" in result ? result.reason : "time", data.providerId)
            return
        }

        key = ""
        // saved even if the window was closed meanwhile, as the key is saved by now
        ai.update((a) => {
            a.llm = { ...a.llm, provider: data.providerId, model: data.model, address: data.address ?? a.llm?.address, plan: result.plan }
            return a
        })
        // the key is saved right away, so what belongs to it is too
        sendMain(Main.SET_STORE_VALUE, { file: "SETTINGS", key: "ai", value: get(ai) })
        llmSession.refreshConfig()

        if (closed) return
        if (result.plan === "zen") zen = true
        else activePopup.set(null)
    }

    onMount(() => {
        choose(providerId)
    })
    onDestroy(() => {
        closed = true
        key = ""
    })
</script>

<div class="connect">
    <div class="question"><T id="bible.ai_which" /></div>

    <div class="choices" class:locked={testing || zen}>
        {#each AI_CHOICES as choice}
            <MaterialButton class="aiChoice" variant="outlined" showOutline={choice.id === providerId} on:click={() => choice.id !== providerId && choose(choice.id)}>
                <span class="choiceText">
                    <span class="choiceTitle">{choice.title.includes(".") ? translateText(choice.title, $dictionary) : choice.title}</span>
                    <span class="choiceSubtitle">{choice.subtitle.includes(".") ? translateText(choice.subtitle, $dictionary) : choice.subtitle}</span>
                </span>
            </MaterialButton>
        {/each}
    </div>

    <div class="fields" class:locked={testing || zen}>
        {#key providerId}
            {#if providerId === "custom"}
                <MaterialTextInput id="ai_address" label="bible.ai_address" value={address} pasteBtn on:input={(e) => (address = e.detail)} on:change={(e) => changeAddress(e.detail)} />
            {/if}

            {#if providerId !== "ollama"}
                <MaterialTextInput id="ai_key" label={showSaved ? "bible.ai_key_saved" : "ai.api_key"} value={key} type="password" pasteBtn pasteReplaces on:input={(e) => (key = e.detail)} on:change={(e) => changeKey(e.detail)} />
            {/if}

            <div class="model">
                {#if providerId === "custom" && !models.length}
                    <MaterialTextInput id="ai_model" label="ai.model" value={model} on:input={(e) => (pickedModel = e.detail)} />
                {:else}
                    <MaterialDropdown label="ai.model" options={modelOptions} value={model} on:change={(e) => (pickedModel = e.detail)} />
                {/if}

                {#if loading}
                    <span class="modelLoader"><Loader size={0.6} /></span>
                {/if}
            </div>
        {/key}
    </div>

    <div class="bottom">
        {#if zen}
            <span class="note strong"><T id="bible.ai_zen" /></span>
            <MaterialButton variant="contained" on:click={() => activePopup.set(null)}>
                <T id="bible.ai_ok" />
            </MaterialButton>
        {:else}
            <span class="note" class:strong={!!problem} role={problem ? "alert" : undefined}>
                {#if problem}
                    <Icon id="info" white right />
                {/if}
                <T id={problem || "bible.ai_key_stays"} />
            </span>
            <MaterialButton class="testSave" variant="contained" icon={testing ? "" : "check"} disabled={testing} on:click={testAndSave}>
                {#if testing}
                    <Loader size={0.4} />
                {/if}
                <T id="bible.ai_test_save" />
            </MaterialButton>
        {/if}
    </div>
</div>

<style>
    .connect {
        display: flex;
        flex-direction: column;
        gap: 15px;

        width: 715px;
        max-width: 100%;
        align-self: center;
    }

    .question {
        font-size: 0.83em;
        margin-bottom: -3px;
    }

    .choices {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
    }
    .choices :global(button.aiChoice) {
        justify-content: flex-start;
        min-height: 62px;
        padding: 0.5rem 15px;
        border-radius: 6px;
        text-align: start;
    }
    .choiceText {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        white-space: normal;
    }
    .choiceTitle {
        font-size: 1.1em;
        font-weight: bold;
    }
    .choiceSubtitle {
        font-weight: normal;
        opacity: 0.7;
    }

    .fields {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .locked {
        pointer-events: none;
        opacity: 0.6;
    }

    .model {
        position: relative;
    }
    .modelLoader {
        position: absolute;
        right: 48px;
        top: 13px;
        pointer-events: none;
    }

    .bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 15px;
    }
    .note {
        font-size: 0.77em;
        opacity: 0.8;
    }
    .note.strong {
        opacity: 1;
        font-weight: bold;
    }
    .bottom :global(button) {
        flex-shrink: 0;
        min-width: 133px;
    }
</style>
