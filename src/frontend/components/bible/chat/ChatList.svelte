<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { activePopup, ai, contextActive, dictionary, language, projects, projectTemplates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { openService } from "../../service/openService"
    import { formatDay } from "../../service/serviceName"
    import { bibleChats, type BibleChats, type ChatListItem, getChatList, NO_SERVICE, openChatId } from "./bibleChats"
    import { connectedAi } from "./connectAi"

    const dispatch = createEventDispatcher<{ choose: void }>()

    let search = ""
    let field: HTMLInputElement | undefined
    onMount(() => field?.focus())

    // the names of the services and the language are read from their stores
    const getGroups = (text: string, chats: BibleChats, serviceId: string, ..._updaters: any[]) => {
        const { current, others } = getChatList(text, chats, serviceId)
        return [
            { title: "bible.this_service", items: current, hasDate: false },
            { title: "bible.other_services", items: others, hasDate: true }
        ].filter((a) => a.items.length)
    }
    $: groups = getGroups(search, $bibleChats, $openService?.id || NO_SERVICE, $projects, $projectTemplates, $dictionary)

    function getPreview({ kind, preview }: ChatListItem, _updater: any) {
        if (kind === "notes") return translateText("bible.sermon_notes", null, [preview])
        return kind === "songs" ? translateText("bible.verses_for_songs") : preview
    }

    $: connected = connectedAi($ai.llm)
    $: connectedName = connected ? [translateText(connected.title, $dictionary), connected.model].filter(Boolean).join(", ") : translateText("bible.ai_none", $dictionary)

    function choose(id: string) {
        openChatId.set(id)
        dispatch("choose")
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Escape" || $activePopup || $contextActive) return
        // it would also clear the screen
        e.preventDefault()
        e.stopPropagation()
        if (search) search = ""
        else dispatch("choose")
    }
</script>

<div class="find">
    <Icon id="search" white />
    <input class="input edit" type="text" spellcheck="false" autocomplete="off" placeholder={translateText("bible.find_chat", $dictionary)} bind:this={field} bind:value={search} on:keydown={keydown} />
</div>

<div class="chats">
    {#each groups as group (group.title)}
        <p class="heading"><T id={group.title} /></p>

        {#each group.items as item (item.id)}
            <button class="chat" class:isOpen={item.id === $openChatId} on:click={() => choose(item.id)}>
                <span class="top">
                    <span class="name">{item.name}</span>
                    {#if group.hasDate && item.modified}
                        <span class="date">{formatDay(new Date(item.modified), $language)}</span>
                    {/if}
                </span>
                {#if item.preview}
                    <span class="preview" dir="auto">{getPreview(item, $dictionary)}</span>
                {/if}
            </button>
        {/each}
    {:else}
        <p class="empty"><T id="empty.search" /></p>
    {/each}
</div>

<div class="connection">
    <span class="connected" data-title={connectedName}>{connectedName}</span>
    <MaterialButton variant="outlined" style="flex-shrink: 0;padding: 5px 12px;" on:click={() => activePopup.set("connect_ai")} white>
        <T id={connected ? "animate.change" : "popup.connect_ai"} />
    </MaterialButton>
</div>

<style>
    .find {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 8px;

        height: 36px;
        margin: 12px 12px 4px;
        padding-inline: 10px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .find:focus-within {
        border-color: var(--secondary);
    }
    .input {
        flex: 1;
        min-width: 0;

        font: inherit;
        color: var(--text);
        background: transparent;
        border: none;
        outline: none;
    }
    .input::placeholder {
        color: var(--text);
        opacity: 0.4;
    }

    .chats {
        flex: 1;
        min-height: 0;
        padding: 0 12px 10px;
        overflow: hidden auto;
    }
    .heading {
        padding: 9px 10px 5px;
        font-size: 0.8em;
        font-weight: bold;
        opacity: 0.6;
    }
    .empty {
        padding: 12px 10px;
        opacity: 0.6;
    }

    .chat {
        display: flex;
        flex-direction: column;
        gap: 3px;

        width: 100%;
        padding: 9px 10px;
        border: none;
        border-radius: 4px;

        font: inherit;
        text-align: start;
        color: inherit;
        background: none;
        cursor: pointer;
    }
    .chat:hover {
        background-color: var(--hover);
    }
    .chat.isOpen {
        background-color: var(--focus);
    }
    .top {
        display: flex;
        align-items: baseline;
        gap: 10px;
        width: 100%;
    }
    .name,
    .preview,
    .connected {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .name {
        flex: 1;
        min-width: 0;
        font-size: 0.95em;
        font-weight: bold;
    }
    .date {
        flex-shrink: 0;
        font-size: 0.8em;
        opacity: 0.6;
    }
    .preview {
        width: 100%;
        font-size: 0.85em;
        opacity: 0.7;
    }

    .connection {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        gap: 10px;

        padding: 10px 14px;
        border-top: 1px solid var(--primary-lighter);
    }
    .connected {
        min-width: 0;
        font-size: 0.85em;
        opacity: 0.8;
    }
</style>
