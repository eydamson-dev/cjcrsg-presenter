<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import type { AIProviderId } from "../../../../types/ai/Ai"
    import { activePopup, ai, categories, contextActive, dictionary, projects, projectTemplates, shows } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Loader from "../../main/Loader.svelte"
    import { openService } from "../../service/openService"
    import { bibleChats, type BibleChats, chatDraft, chatFieldWanted, getChatName, isChatOpen, openChatId, retry, sendQuestion, waitingChats } from "./bibleChats"
    import ChatAnswer from "./ChatAnswer.svelte"
    import ChatList from "./ChatList.svelte"
    import { chatError, connectedAi } from "./connectAi"
    import ModelButton from "./ModelButton.svelte"
    import NotesField from "./NotesField.svelte"
    import { getSongTitles } from "./serviceSongs"

    const EXAMPLES = ["bible.example_story", "bible.example_situation", "bible.example_person"]

    // the names of the services and the language are read from their stores
    const getName = (id: string, chats: BibleChats, ..._updaters: any[]) => getChatName(id, chats)
    $: name = getName($openChatId, $bibleChats, $projects, $projectTemplates, $dictionary)
    $: messages = $bibleChats[$openChatId]?.messages || []
    $: isWaiting = $waitingChats.includes($openChatId)
    $: isConnected = !!connectedAi($ai.llm)

    let isListOpen = false

    $: providerId = $ai.llm?.provider as AIProviderId
    const connect = () => activePopup.set("connect_ai")

    // THE MODELS

    let isModelListOpen = false
    // the list can not be higher than this
    let messagesHeight = 0
    $: if ($activePopup || isListOpen) isModelListOpen = false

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

    // words from the search that could not be sent
    $: if ($chatDraft) takeDraft()
    function takeDraft() {
        text = $chatDraft
        notes = null
        chatDraft.set("")
    }

    // SERMON NOTES AND SONGS

    /** Null while the field for the notes is closed. */
    let notes: string | null = null

    async function pasteNotes() {
        let pasted = ""
        try {
            pasted = await navigator.clipboard.readText()
        } catch (err) {
            console.error("Could not read the clipboard:", err)
        }
        notes = pasted.trim()
    }

    function findVerses() {
        if (notes !== null && sendQuestion(notes, "notes")) closeNotes()
    }

    function closeNotes() {
        notes = null
        chatFieldWanted.set(true)
    }

    function askForSongs() {
        const service = $openService
        const items = service ? (service.isTemplate ? $projectTemplates : $projects)[service.id]?.shows || [] : []
        const titles = getSongTitles(items, $shows, $categories)
        if (!titles.length) return newToast("bible.no_songs")

        sendQuestion(translateText("bible.songs_question", null, [titles.join(", ")]), "songs")
    }

    let shownNotes: { [id: string]: boolean } = {}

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

    // asked from the search while the other chats are listed
    $: if ($chatFieldWanted) isListOpen = false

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

    /** A new answer that does not fit is read from its start, unless someone scrolled away. */
    function showStart({ detail: answer }: CustomEvent<HTMLElement>) {
        if (!messagesElem || Math.abs(messagesElem.scrollTop) > 5 || answer.offsetHeight < messagesElem.clientHeight) return
        answer.scrollIntoView({ block: "start" })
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
        <div class="messages" bind:this={messagesElem} bind:clientHeight={messagesHeight}>
            <div class="list">
                {#each messages as message, i (message.id)}
                    {#if message.role === "assistant"}
                        <ChatAnswer {message} on:ready={(e) => i === messages.length - 1 && showStart(e)} />
                    {:else}
                        {#if message.kind === "notes"}
                            <button class="question notes" dir="auto" on:click={() => (shownNotes[message.id] = !shownNotes[message.id])}>
                                <span class="notesText" class:isShort={!shownNotes[message.id]}>{message.text}</span>
                            </button>
                        {:else}
                            <p class="question" dir="auto">{message.text}</p>
                        {/if}

                        {#if message.error}
                            {@const failure = chatError({ ...message, error: message.error }, providerId)}
                            <div class="failed">
                                <p class="sentence">
                                    {#each translateText(failure.text, $dictionary).split("$1") as part, j}{#if j}<b>{message.model}</b>{/if}{part}{/each}
                                </p>
                                {#if isConnected && i === messages.length - 1}
                                    <div class="buttons">
                                        <MaterialButton variant="outlined" style="padding: 6px 14px;" on:click={retry}>
                                            <T id="bible.try_again" />
                                        </MaterialButton>
                                        {#if failure.pick}
                                            <MaterialButton variant="outlined" style="padding: 6px 14px;" on:click={() => (isModelListOpen = true)}>
                                                <T id="bible.pick_model" />
                                            </MaterialButton>
                                        {/if}
                                        {#if failure.connect}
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
            {#if isConnected && notes !== null}
                <!-- "Pick another model" of an error also works while the notes are open -->
                <div class="anchor">
                    <ModelButton bind:isOpen={isModelListOpen} maxHeight={messagesHeight - 8} hideButton />
                </div>
                <NotesField bind:text={notes} {isWaiting} on:find={findVerses} on:cancel={closeNotes} />
            {:else if isConnected}
                <div class="chips">
                    <MaterialButton variant="outlined" icon="music" style="border-radius: 20px;padding: 4px 12px;font-size: 0.85em;font-weight: normal;" disabled={isWaiting} on:click={askForSongs}>
                        <T id="bible.verses_for_songs" />
                    </MaterialButton>
                    <MaterialButton variant="outlined" icon="paste" style="border-radius: 20px;padding: 4px 12px;font-size: 0.85em;font-weight: normal;" on:click={pasteNotes}>
                        <T id="bible.paste_notes" />
                    </MaterialButton>
                    <ModelButton bind:isOpen={isModelListOpen} maxHeight={messagesHeight - 8} />
                </div>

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
    /* lines stay easy to read over all of the middle */
    .list,
    .bottom {
        width: 100%;
        max-width: 860px;
        margin-inline: auto;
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

    .question.notes {
        flex-shrink: 0;
        font-family: inherit;
        text-align: start;
        border: none;
        cursor: pointer;
    }
    .notesText {
        display: block;
    }
    .notesText.isShort {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 6;
        line-clamp: 6;
        overflow: hidden;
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
        overflow-wrap: anywhere;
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
    /* the list of models opens above these */
    .chips,
    .anchor {
        position: relative;
    }
    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 8px;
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
