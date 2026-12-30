<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import type { AiFailReason, AIProviderId } from "../../../../types/ai/Ai"
    import { activePopup, ai, contextActive, dictionary, projects, projectTemplates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Loader from "../../main/Loader.svelte"
    import { bibleChats, type BibleChats, chatFieldWanted, getChatName, isChatOpen, openChatId, retry, sendQuestion, waitingChats } from "./bibleChats"
    import ChatAnswer from "./ChatAnswer.svelte"
    import ChatList from "./ChatList.svelte"
    import { connectedAi, failText } from "./connectAi"

    const EXAMPLES = ["bible.example_story", "bible.example_situation", "bible.example_person"]
    // trying again does not help before the connection is changed
    const CONNECTION_REASONS: AiFailReason[] = ["key", "plan", "model", "address"]

    // the names of the services and the language are read from their stores
    const getName = (id: string, chats: BibleChats, ..._updaters: any[]) => getChatName(id, chats)
    $: name = getName($openChatId, $bibleChats, $projects, $projectTemplates, $dictionary)
    $: messages = $bibleChats[$openChatId]?.messages || []
    $: isWaiting = $waitingChats.includes($openChatId)
    $: isConnected = !!connectedAi($ai.llm)

    let isListOpen = false

    function getErrorText(reason: AiFailReason) {
        return reason === "key" ? "bible.chat_fail_key" : failText(reason, $ai.llm?.provider as AIProviderId)
    }

    const connect = () => activePopup.set("connect_ai")

    // FIELD

    let field: HTMLTextAreaElement | undefined
    let text = ""

    function send() {
        if (sendQuestion(text)) text = ""
    }

    function sendExample(id: string) {
        sendQuestion(translateText(id))
        field?.focus()
    }

    function keydown(e: KeyboardEvent) {
        if (e.isComposing || $activePopup || $contextActive) return

        if (e.key === "Escape") {
            // it would also clear the screen
            e.preventDefault()
            e.stopPropagation()
        } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault()
            if (!e.repeat) send()
        }
    }

    // not behind "Connect your AI"
    $: if ($chatFieldWanted && field && !$activePopup) takeFocus()
    async function takeFocus() {
        chatFieldWanted.set(false)
        await tick()
        field?.focus()
    }
    onDestroy(() => chatFieldWanted.set(false))

    function closeList() {
        isListOpen = false
        chatFieldWanted.set(true)
    }

    // SCROLL

    let messagesElem: HTMLElement | undefined
    $: scrollToNewest($openChatId, messages.length, isWaiting)
    async function scrollToNewest(_id: string, _count: number, _isWaiting: boolean) {
        await tick()
        // it counts from the bottom, and stays there when the cards come
        messagesElem?.scrollTo({ top: 0 })
    }
</script>

<div class="bibleChat">
    <div class="head">
        <Icon id="ai" />
        <span class="name" data-title={name}>{name}</span>
        <MaterialButton style="flex-shrink: 0;padding: 6px;" title="bible.find_chat" isActive={isListOpen} on:click={() => (isListOpen ? closeList() : (isListOpen = true))}>
            <Icon id="history" size={1.2} white={isListOpen} />
        </MaterialButton>
        <MaterialButton style="flex-shrink: 0;padding: 6px;" title="actions.close" on:click={() => isChatOpen.set(false)}>
            <Icon id="close" size={1.2} white />
        </MaterialButton>
    </div>

    {#if isListOpen}
        <ChatList on:choose={closeList} />
    {:else}
        <div class="messages" bind:this={messagesElem}>
            <div class="list">
                {#each messages as message, i (message.id)}
                    {#if message.role === "assistant"}
                        <ChatAnswer {message} />
                    {:else}
                        <p class="question" dir="auto">{message.text}</p>

                        {#if message.error}
                            <div class="failed">
                                <p class="sentence"><T id={getErrorText(message.error)} /></p>
                                {#if isConnected && i === messages.length - 1}
                                    <div class="buttons">
                                        <MaterialButton variant="outlined" icon="refresh" style="padding: 6px 14px;" on:click={retry}>
                                            <T id="bible.try_again" />
                                        </MaterialButton>
                                        {#if CONNECTION_REASONS.includes(message.error)}
                                            <MaterialButton variant="outlined" icon="ai" style="padding: 6px 14px;" on:click={connect}>
                                                <T id="popup.connect_ai" />
                                            </MaterialButton>
                                        {/if}
                                    </div>
                                {/if}
                            </div>
                        {/if}
                    {/if}
                {/each}

                {#if isWaiting}
                    <div class="waiting" role="status">
                        <Loader size={0.5} />
                        <T id="bible.looking" />
                    </div>
                {:else if !messages.length && isConnected}
                    <div class="examples">
                        <p class="hint"><T id="bible.examples" /></p>
                        {#each EXAMPLES as id}
                            <button class="example" on:click={() => sendExample(id)}><T {id} /></button>
                        {/each}
                    </div>
                {/if}
            </div>
        </div>

        <div class="bottom">
            {#if isConnected}
                <div class="field">
                    <!-- "edit": the keys typed here do not move the verses on the screen -->
                    <textarea class="input edit" rows="1" placeholder={translateText("bible.ask_placeholder", $dictionary)} bind:this={field} bind:value={text} on:keydown={keydown} />
                    <MaterialButton style="flex-shrink: 0;padding: 6px;" title="chat.send" disabled={isWaiting || !text.trim()} on:click={send}>
                        <Icon id="send" size={1.1} />
                    </MaterialButton>
                </div>
            {:else}
                <MaterialButton variant="contained" icon="ai" style="width: 100%;" on:click={connect}>
                    <T id="popup.connect_ai" />
                </MaterialButton>
            {/if}
        </div>
    {/if}
</div>

<style>
    .bibleChat {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .head {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 4px;

        height: 42px;
        padding-inline: 14px 8px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .name {
        flex: 1;
        min-width: 0;
        margin-inline-start: 6px;

        font-size: 0.95em;
        font-weight: bold;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    /* from the bottom up */
    .messages {
        display: flex;
        flex: 1;
        flex-direction: column-reverse;
        min-height: 0;
        overflow: hidden auto;
    }
    .list {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 12px;
        padding: 12px 14px;
    }

    .question {
        align-self: flex-end;
        max-width: 85%;
        padding: 8px 13px;

        font-size: 0.95em;
        font-weight: 500;
        line-height: 1.4;
        color: var(--secondary-text);
        background-color: var(--secondary);
        border-radius: 10px;
        border-end-end-radius: 2px;

        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .failed {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
    .sentence {
        font-size: 0.95em;
        line-height: 1.45;
        white-space: normal;
    }
    .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .waiting {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 0.95em;
    }

    .examples {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        font-size: 0.95em;
    }
    .hint {
        white-space: normal;
        opacity: 0.6;
    }
    .example {
        padding: 4px 0;

        font: inherit;
        text-align: start;
        white-space: normal;
        color: var(--secondary);
        background: none;
        border: none;
        cursor: pointer;
    }
    .example:hover {
        text-decoration: underline;
    }

    .bottom {
        flex-shrink: 0;
        padding: 4px 14px 12px;
    }
    .field {
        display: flex;
        align-items: flex-end;
        gap: 4px;

        padding: 4px 6px 4px 12px;
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .field:focus-within {
        border-color: var(--secondary);
    }
    .input {
        flex: 1;
        min-width: 0;
        /* five lines */
        max-height: calc(5 * 1.4em + 10px);
        padding: 5px 0;

        field-sizing: content;
        resize: none;
        overflow: hidden auto;

        font: inherit;
        font-size: 0.95em;
        line-height: 1.4;
        color: var(--text);
        background: transparent;
        border: none;
        outline: none;
    }
    .input::placeholder {
        color: var(--text);
        opacity: 0.4;
    }
</style>
