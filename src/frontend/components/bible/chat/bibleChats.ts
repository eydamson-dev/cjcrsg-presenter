import { uid } from "uid"
import { derived, get, writable } from "svelte/store"
import type { AiFailReason, AIProviderId, ModelOption } from "../../../../types/ai/Ai"
import type { LlmSettings } from "../../../../types/ai/AiSettings"
import { Main } from "../../../../types/IPC/Main"
import { requestMain, sendMain } from "../../../IPC/main"
import { activePopup, ai, projects, projectTemplates, saved, scriptures } from "../../../stores"
import { isMainWindow, newToast } from "../../../utils/common"
import { translateText } from "../../../utils/language"
import { openService } from "../../service/openService"
import { getShortName } from "../bibles"
import { normalize } from "../bibleSearch"
import { openBibleId } from "../openBible"
import { askBible, AskError, type AskMessage, type Place, type QuestionKind } from "./askBible"
import { chosenModel, listKey } from "./connectAi"

/** "error" is on a question that got no answer, with the name of the model that was asked. "places" can have some that are not in the open Bible. */
export type ChatMessage = { id: string; role: "user" | "assistant"; text: string; kind?: QuestionKind; places?: Place[]; error?: AiFailReason; model?: string; free?: boolean; time: number }
/** The id is the one of the service. "session" is what the AI knows the chat by. */
export type BibleChat = { id: string; name: string; session: string; modified: number; messages: ChatMessage[] }
export type BibleChats = { [id: string]: BibleChat }

/** "preview" is the first question. */
export type ChatListItem = { id: string; name: string; modified: number; preview: string; kind?: QuestionKind }

export const NO_SERVICE = "none"
const MAX_LETTERS = 30000
const MAX_SENT = 20
const MAX_PREVIEW = 100

export const bibleChats = writable<BibleChats>({})

/** The chats that wait for an answer. */
export const waitingChats = writable<string[]>([])

export const isChatOpen = writable(false)

/** Set when the field of the chat should get the cursor. */
export const chatFieldWanted = writable(false)

/** Words to put in the field of the chat. */
export const chatDraft = writable("")

/** Opens the chat beside the Bible, and "Connect your AI" over it when there is none. */
export function openChat() {
    isChatOpen.set(true)
    chatFieldWanted.set(true)
    if (!isConnected()) activePopup.set("connect_ai")
}

const serviceId = derived(openService, (service) => service?.id || NO_SERVICE)

/** The chat of the open service. Another one can be set, until another service opens. */
export const openChatId = writable(NO_SERVICE)
serviceId.subscribe((id) => openChatId.set(id))

// SAVED

let loading: Promise<void> | null = null
let isLoaded = false

// an output loads this file too, but it never opens the chat
isChatOpen.subscribe((isOpen) => {
    if (isOpen) loadChats()
})

/** Reads the saved chats once. It is tried again the next time when it fails. */
export function loadChats(): Promise<void> {
    if (!isMainWindow()) return Promise.resolve()
    return (loading ??= readSaved())
}

async function readSaved() {
    const saved = await requestMain(Main.GET_STORE_VALUE, { file: "BIBLE_CHATS", key: "chats" })
    // no answer: saving now would write over the chats that are there
    if (saved === undefined) {
        loading = null
        return
    }

    const old = readChats(saved)
    bibleChats.update((current) => {
        const chats = { ...old, ...current }
        // something can be asked before the old messages are there
        for (const id of Object.keys(current)) {
            if (old[id]) chats[id] = { ...current[id], session: old[id].session, messages: [...old[id].messages, ...current[id].messages] }
        }
        return chats
    })
    isLoaded = true
    if (get(waitingChats).length) saveChats()

    projects.subscribe(updateNames)
    projectTemplates.subscribe(updateNames)
}

function readChats(saved: any): BibleChats {
    const chats: BibleChats = {}
    Object.entries<any>(saved || {}).forEach(([id, chat]) => {
        if (!Array.isArray(chat?.messages)) return

        const messages: ChatMessage[] = chat.messages.filter((a: any) => a?.id && typeof a.text === "string")
        // the app was closed before the answer came
        const last = messages[messages.length - 1]
        if (last?.role === "user" && !last.error) messages[messages.length - 1] = { ...last, error: "other" }
        chats[id] = { id, name: chat.name || "", session: chat.session || uid(), modified: chat.modified || 0, messages }
    })
    return chats
}

function saveChats() {
    // the ids can have dots, so never only one of them
    if (isLoaded) sendMain(Main.SET_STORE_VALUE, { file: "BIBLE_CHATS", key: "chats", value: get(bibleChats) })
}

// NAMES

const getServiceName = (id: string) => (get(projects)[id] || get(projectTemplates)[id])?.name

// the chat of a service that was deleted keeps its last name
function updateNames() {
    const changed = Object.values(get(bibleChats)).filter((chat) => (getServiceName(chat.id) ?? chat.name) !== chat.name)
    if (!changed.length) return

    bibleChats.update((chats) => ({ ...chats, ...Object.fromEntries(changed.map((chat) => [chat.id, { ...chat, name: getServiceName(chat.id)! }])) }))
    saveChats()
}

/** The name to show, also for a service that has no chat yet. */
export function getChatName(id: string, chats = get(bibleChats)) {
    if (id === NO_SERVICE) return translateText("bible.without_service")
    return getServiceName(id) || chats[id]?.name || translateText("main.unnamed")
}

// ASK

/**
 * Asks in the open chat, and adds the answer to that one when it comes.
 * Returns if the question was taken: not when no AI is connected, when the chat still waits, or when the text is too long.
 */
export function sendQuestion(text: string, kind?: QuestionKind): boolean {
    const question = text.trim()
    const id = get(openChatId)
    if (!question || !canAsk(id)) return false
    if (question.length > MAX_LETTERS) {
        newToast("bible.notes_too_long")
        return false
    }

    addMessage(id, { role: "user", text: question, ...(kind && { kind }) })
    ask(id)
    return true
}

/** Asks the last question of the open chat again, after an error. */
export function retry(): boolean {
    const id = get(openChatId)
    const last = get(bibleChats)[id]?.messages.slice(-1)[0]
    if (!last?.error || !canAsk(id)) return false

    setError(id, last.id, undefined)
    ask(id)
    return true
}

const isConnected = () => (get(ai).llm?.provider || "none") !== "none"

function canAsk(id: string) {
    return isMainWindow() && isConnected() && !get(waitingChats).includes(id)
}

async function ask(id: string) {
    waitingChats.update((a) => [...a, id])
    const question = get(bibleChats)[id].messages.slice(-1)[0]
    const bible = get(scriptures)[get(openBibleId)]
    const bibleName = getShortName(bible?.customName || bible?.name || "")
    let asked: ModelOption | undefined

    try {
        // the AI should know the earlier questions
        await loadChats()
        const { messages, session } = get(bibleChats)[id]
        // another one can be chosen while this one answers
        const llm = get(ai).llm || {}
        asked = chosenModel(llm, get(modelLists)[listKey(llm)])
        const { text, places } = await askBible(getHistory(messages), { sessionId: session, bibleName, kind: question.kind })
        addMessage(id, { role: "assistant", text, places, ...(question.kind && { kind: question.kind }) })
    } catch (err) {
        const reason = err instanceof AskError ? err.reason : "other"
        console.error("The Bible chat got no answer:", err instanceof AskError ? reason : err)
        setError(id, question.id, reason, asked)
    }
    waitingChats.update((a) => a.filter((chatId) => chatId !== id))
}

function addMessage(id: string, message: Omit<ChatMessage, "id" | "time">) {
    const time = Date.now()
    bibleChats.update((chats) => {
        const chat = chats[id] || { id, name: getServiceName(id) || "", session: uid(), messages: [] }
        return { ...chats, [id]: { ...chat, modified: time, messages: [...chat.messages, { ...message, id: uid(), time }] } }
    })
    saveChats()
}

function setError(id: string, messageId: string, error: AiFailReason | undefined, asked?: ModelOption) {
    const about = { error, model: asked?.name || undefined, free: asked?.free || undefined }
    bibleChats.update((chats) => ({ ...chats, [id]: { ...chats[id], messages: chats[id].messages.map((a) => (a.id === messageId ? { ...a, ...about } : a)) } }))
    saveChats()
}

/** What is sent to the AI. A question without an answer is left out, except the last one. */
export function getHistory(messages: ChatMessage[]): AskMessage[] {
    return messages
        .filter((a) => !a.error)
        .slice(-MAX_SENT)
        .map(({ role, text, kind, places = [] }) => {
            if (role === "assistant") return { role, content: JSON.stringify({ text, places: places.map(({ book, chapter, from, to }) => ({ book, chapter, from, to })) }) }
            return { role, content: kind === "notes" ? `Find the verses for these sermon notes:\n\n<notes>\n${text}\n</notes>` : text }
        })
}

// MODELS

/** The lists of models of this start. The one of the connection in use is also kept in the settings, for the next start. */
export const modelLists = writable<{ [key: string]: ModelOption[] }>({})

// an answer that is still on its way belongs to the connection before
let connection = 0

/** Empty when the list of the connected AI can not be read. A kept list is given at once, the new one comes to "modelLists" later. */
export async function readModels(llm: LlmSettings): Promise<ModelOption[]> {
    const key = listKey(llm)
    const read = get(modelLists)[key]
    if (read) return read

    const kept = get(ai).llm?.kept
    if (kept?.key !== key) return fetchModels(llm)

    modelLists.update((a) => ({ ...a, [key]: kept.models }))
    fetchModels(llm).catch((err) => console.error("The list of models was not read:", err))
    return kept.models
}

async function fetchModels(llm: LlmSettings): Promise<ModelOption[]> {
    const key = listKey(llm)
    const asked = connection
    const providerId = llm.provider as AIProviderId
    const result = await requestMain(Main.AI_LIST_MODELS, { providerId, address: providerId === "custom" ? llm.address : undefined, plan: llm.plan })
    if (!Array.isArray(result) || !result.length) return []

    if (asked !== connection) return result
    modelLists.update((a) => ({ ...a, [key]: result }))
    keepModels(key, result)
    return result
}

function keepModels(key: string, models: ModelOption[]) {
    // read now: another model or level can have been chosen meanwhile
    const llm = get(ai).llm
    if (!llm || listKey(llm) !== key) return

    const wasSaved = get(saved)
    ai.update((a) => ({ ...a, llm: { ...llm, kept: { key, models } } }))
    sendMain(Main.SET_STORE_VALUE, { file: "SETTINGS", key: "ai", value: get(ai) })
    // it is stored now, and should not ask the user to save
    if (wasSaved) saved.set(true)
}

/** After "AI settings": another connection or key can have other models. The settings are saved by the caller. */
export function forgetModels() {
    connection++
    ai.update((a) => (a.llm ? { ...a, llm: { ...a.llm, kept: undefined } } : a))
    modelLists.set({})
}

// LIST

/** The chat of the open service, also when it is still empty, and the other ones with the newest first. */
export function getChatList(search = "", chats = get(bibleChats), openId = get(serviceId)): { current: ChatListItem[]; others: ChatListItem[] } {
    const words = normalize(search).split(" ")
    const all = { [openId]: { id: openId, name: "", session: "", modified: 0, messages: [] }, ...chats }

    const items = Object.values<BibleChat>(all).flatMap((chat): ChatListItem[] => {
        const name = getChatName(chat.id, chats)
        const content = normalize([name, ...chat.messages.flatMap((a) => [a.text, ...(a.places || []).map((place) => place.note)])].join(" "))
        if (!words.every((word) => content.includes(word))) return []

        const first = chat.messages.find((a) => a.role === "user")
        const preview = (first?.text || "").replace(/\s+/g, " ").slice(0, MAX_PREVIEW)
        return [{ id: chat.id, name, modified: chat.modified, preview, ...(first?.kind && { kind: first.kind }) }]
    })

    return { current: items.filter((a) => a.id === openId), others: items.filter((a) => a.id !== openId).sort((a, b) => b.modified - a.modified) }
}
