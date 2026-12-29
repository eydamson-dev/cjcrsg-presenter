<script lang="ts">
    import Icon from "../../../components/helpers/Icon.svelte"
    import T from "../../../components/helpers/T.svelte"
    import HRule from "../../../components/input/HRule.svelte"
    import Link from "../../../components/inputs/Link.svelte"
    import MaterialButton from "../../../components/inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../../components/inputs/MaterialDropdown.svelte"
    import { connectedAi } from "../../../components/bible/chat/connectAi"
    import { activePopup, ai, dictionary, popupData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { llmSession } from "../../llm/llmSession"
    import { resolveSttEngine } from "../../stt/stt"
    import LlmFiles from "./LlmFiles.svelte"
    import NemotronOptions from "./NemotronOptions.svelte"

    const mode = $popupData.mode
    popupData.set({})

    $: sttOptions = $ai.stt || {}

    function updateValue(key: string, value: any) {
        ai.update((a) => {
            const keys = key.toString().split(".")
            if (keys.length === 1) {
                a[key] = value
                return a
            }

            if (!a[keys[0]]) a[keys[0]] = {}
            a[keys[0]][keys[1]] = value

            return a
        })
    }

    const sttEngines = [
        { value: "nemotron", label: "Nemotron", data: "Transcribes as you speak, so references are picked up almost immediately. Supports around 40 languages." }
        // other models in the future?
    ]
    $: selectedSttEngine = sttOptions.engine || resolveSttEngine()

    $: connected = connectedAi($ai.llm)
    $: connectedName = connected ? [translateText(connected.title, $dictionary), connected.model].filter(Boolean).join(", ") : ""
    $: llmChoices = [
        { value: "on", label: connectedName },
        { value: "none", label: translateText("main.none", $dictionary) }
    ]

    function chooseLlm(value: string) {
        if (value !== "none") return
        updateValue("llm.provider", "none")
        llmSession.refreshConfig()
    }

    let showMore = false
</script>

{#if !mode}
    <MaterialButton class="popup-options {showMore ? 'active' : ''}" icon="options" iconSize={1.3} title={showMore ? "actions.close" : "create_show.more_options"} on:click={() => (showMore = !showMore)} white />
{/if}

{#if !mode || mode === "setup"}
    <div style="display: flex;justify-content: center;font-size: 0.9em;">
        <Link url="https://freeshow.app/docs/smart">
            <T id="main.docs" />
            <Icon id="launch" white />
        </Link>
    </div>
{/if}

{#if !mode || mode === "transcription" || mode === "setup"}
    {#if !mode || mode === "setup"}
        <!-- Speech to text -->
        <HRule title="ai.transcription" />
    {/if}

    <MaterialDropdown label="ai.engine" options={sttEngines} value={selectedSttEngine} on:change={(e) => updateValue("stt.engine", e.detail)} />

    {#if selectedSttEngine === "nemotron"}
        <NemotronOptions />
    {/if}
{/if}

{#if !mode || mode === "llm"}
    {#if !mode}
        <!-- LLM -->
        <HRule title="LLM" />
    {/if}

    {#if connected}
        <MaterialDropdown label="bible.ai_connected" options={llmChoices} value="on" on:change={(e) => chooseLlm(e.detail)} />
    {:else}
        <p class="noAi"><T id="bible.ai_none" /></p>
    {/if}

    <MaterialButton variant="outlined" icon="ai" style="margin-top: 10px;" on:click={() => activePopup.set("connect_ai")}>
        <T id="popup.connect_ai" />
    </MaterialButton>
{/if}

{#if showMore}
    <!-- Download manager -->
    <HRule title="settings.files" />

    <LlmFiles />
{/if}

<style>
    .noAi {
        opacity: 0.7;
        padding: 5px 0;
    }
</style>
