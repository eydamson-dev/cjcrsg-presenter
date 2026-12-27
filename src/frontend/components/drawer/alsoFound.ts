import { get, writable } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { FileFolder } from "../../../types/Main"
import type { Show, ShowList } from "../../../types/Show"
import { requestMain } from "../../IPC/main"
import { activeTagFilter, audioFolders, categories, drawerTabsData, mediaFolders, overlayCategories, overlays, scriptures, showsCache, sortedShowsList } from "../../stores"
import { getAccess } from "../../utils/profile"
import { formatSearch, showSearch } from "../../utils/search"
import { audioExtensions, imageExtensions, videoExtensions } from "../../values/extensions"
import { keysToID, sortByName } from "../helpers/array"
import { getEditorKind } from "../present/itemKind"
import { highlightText } from "../quicksearch/searchHighlight"

export type FoundTab = "shows" | "media" | "audio" | "overlays"
export type FoundItem = { id: string; type: "show" | "image" | "video" | "audio" | "overlay"; name: string; icon: string; kind: string }
export type FoundGroup = { tab: FoundTab; items: FoundItem[] }

const GROUPS: FoundTab[] = ["shows", "media", "audio", "overlays"]
const TYPING_TIME = 200
const FOLDER_TIME = 5000
/** Folders inside the added folders, the same as when one folder is open and searched. */
export const SEARCH_DEPTH = 5
/** Many files can take longer than the usual 15 seconds. */
const MAX_READ_TIME = 120000
/** The search in the Bible needs this many letters. */
const MIN_BIBLE_LENGTH = 3

/** What the search finds outside of the open tab. The query is empty when there is nothing to look for. */
export const alsoFound = writable<{ query: string; groups: FoundGroup[]; bible: boolean }>({ query: "", groups: [], bible: false })

export const isSearchQuery = (searchValue: string) => formatSearch(searchValue).trim().length > 1

let latestSearch = 0
let timeout: NodeJS.Timeout | null = null
let lastPlace = ""

/** Looks in the other tabs, a moment after the last change. */
export function searchOtherTabs(openTab: string, searchValue: string) {
    const query = searchValue.trim()
    const place = `${openTab}_${get(drawerTabsData)[openTab]?.activeSubTab}`
    const isTyping = isSearchQuery(query) && place === lastPlace
    lastPlace = place

    latestSearch++
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => search(openTab, query), isTyping ? TYPING_TIME : 0)
}

async function search(openTab: string, query: string) {
    if (!isSearchQuery(query)) {
        if (get(alsoFound).query) alsoFound.set({ query: "", groups: [], bible: false })
        return
    }

    const id = ++latestSearch
    const canOpen = (tab: string) => get(drawerTabsData)[tab]?.enabled !== false && getAccess(tab).global !== "none"
    const tabs = GROUPS.filter((tab) => canOpen(tab) && (tab !== openTab || tab === "shows"))
    const bible = openTab !== "scripture" && query.length >= MIN_BIBLE_LENGTH && canOpen("scripture") && Object.keys(get(scriptures)).length > 0

    const found: { [key in FoundTab]?: FoundItem[] } = {}
    const show = () => alsoFound.set({ query, bible, groups: getGroups(tabs, found) })

    if (tabs.includes("shows")) found.shows = findShows(query, openTab === "shows")
    if (tabs.includes("overlays")) found.overlays = findOverlays(query)

    const folderTabs = tabs.filter((tab): tab is "media" | "audio" => tab === "media" || tab === "audio")
    const findFiles = () => folderTabs.forEach((tab) => (found[tab] = findByName(folders[tab].files, query)))
    findFiles()
    show()

    // the folders can be slow, and there might be a newer search when they are read
    const isRead = await Promise.all(folderTabs.map(readFolders))
    if (id !== latestSearch || !isRead.includes(true)) return

    findFiles()
    show()
}

/** The groups in the order of the tabs, without the empty ones. */
export function getGroups(tabs: FoundTab[], found: { [key in FoundTab]?: FoundItem[] }): FoundGroup[] {
    return GROUPS.filter((tab) => tabs.includes(tab) && found[tab]?.length).map((tab) => ({ tab, items: found[tab]! }))
}

/** If the name has the query anywhere in it, without looking at spaces and signs. */
export const matchesName = (name: string, query: string) => formatSearch(name, true).includes(formatSearch(query, true))

/** Names with the query anywhere in them, the ones that start with it first. */
export function findByName<T extends { name: string }>(items: T[], query: string): T[] {
    const needle = formatSearch(query, true)
    const first: T[] = []
    const other: T[] = []
    items.forEach((item) => {
        const position = formatSearch(item.name, true).indexOf(needle)
        if (position === 0) first.push(item)
        else if (position > 0) other.push(item)
    })
    return [...first, ...other]
}

// LIBRARY

function findShows(query: string, isLibraryOpen: boolean): FoundItem[] {
    const access = getAccess("shows")
    const category = get(drawerTabsData).shows?.activeSubTab ?? null
    const tags = get(activeTagFilter)
    // the open list already has them all
    if (isLibraryOpen && category === "all" && !tags.length) return []

    const allCategories = get(categories)
    const list = get(sortedShowsList).filter((show) => !allCategories[show.category || ""]?.isArchive && access[show.category || ""] !== "none" && !(isLibraryOpen && isInOpenList(show, category, tags)))

    return showSearch(query, list).map((show) => {
        const kind = getShowKind(show)
        return { id: show.id, type: "show", name: show.name, icon: kind || "shows", kind: kind && `create_show.${kind}` }
    })
}

/** If the category and tags that are open in the library include it. */
export function isInOpenList(show: ShowList, category: string | null, tags: string[]) {
    if (tags.some((tag) => !show.quickAccess?.tags?.includes(tag))) return false
    if (category === "all") return true
    if (category === "locked") return !!show.locked
    if (category === "unlabeled") return show.category === null || !get(categories)[show.category]
    return show.category === category
}

/** Nothing if it's not opened yet and the category does not tell. */
export function getShowKind(show: ShowList): "song" | "presentation" | "" {
    const loaded = get(showsCache)[show.id]
    if (getEditorKind(loaded || (show as unknown as Show), get(categories)) === "song") return "song"
    if (loaded || show.category === "presentation" || get(categories)[show.category || ""]?.icon === "presentation") return "presentation"
    return ""
}

// OVERLAYS

function findOverlays(query: string): FoundItem[] {
    const access = getAccess("overlays")
    const list = keysToID(get(overlays)).filter((overlay) => !get(overlayCategories)[overlay.category || ""]?.isArchive && access[overlay.category || ""] !== "none")
    return findByName(sortByName(list), query).map(({ id, name }) => ({ id, type: "overlay", name, icon: "overlays", kind: "" }))
}

// MEDIA & AUDIO

type Folders = { key: string; content: FileFolder[]; files: FoundItem[]; time: number; reading: Promise<boolean> | null }
const folders: { [key in "media" | "audio"]: Folders } = {
    media: { key: "", content: [], files: [], time: 0, reading: null },
    audio: { key: "", content: [], files: [], time: 0, reading: null }
}

/** Everything in the added folders and the folders inside them, for a search in the "All" list. */
export async function getSearchFolders(tab: "media" | "audio"): Promise<FileFolder[]> {
    await readFolders(tab)
    return folders[tab].content
}

/** Reads the folders again when it's a while ago, so new files are found. Returns if there is something new. */
function readFolders(tab: "media" | "audio"): Promise<boolean> {
    const paths = Object.values(get(tab === "media" ? mediaFolders : audioFolders))
        .map((folder) => folder.path || "")
        .filter(Boolean)
    const key = paths.join("|")

    if (folders[tab].key !== key) folders[tab] = { key, content: [], files: [], time: 0, reading: null }
    const current = folders[tab]
    if (current.reading) return current.reading
    if (!paths.length || Date.now() - current.time < FOLDER_TIME) return Promise.resolve(false)

    current.reading = requestMain(Main.READ_FOLDER, { path: paths, depth: SEARCH_DEPTH }, undefined, MAX_READ_TIME).then((data) => {
        if (data) {
            current.content = Object.values(data)
            current.files = sortByName(current.content.flatMap((file) => (file.isFolder ? [] : getFile(tab, file.path, file.name))))
        }
        current.time = Date.now()
        current.reading = null
        return true
    })
    return current.reading
}

function getFile(tab: "media" | "audio", id: string, name: string): FoundItem[] {
    const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase()
    if (tab === "audio") return audioExtensions.includes(extension) ? [{ id, type: "audio", name, icon: "audio", kind: "tabs.audio" }] : []
    if (videoExtensions.includes(extension)) return [{ id, type: "video", name, icon: "media", kind: "items.video" }]
    if (imageExtensions.includes(extension)) return [{ id, type: "image", name, icon: "media", kind: "drawer.picture" }]
    return []
}

// LIST

/** The rows to draw. It's a full window from the first one in view, so there are always enough. */
export function getRowsInView(count: number, rowHeight: number, listTop: number, windowHeight: number) {
    const EXTRA = 10
    const first = Math.floor(Math.max(0, -listTop) / rowHeight)
    return { start: Math.min(count, Math.max(0, first - EXTRA)), end: Math.min(count, first + Math.ceil(windowHeight / rowHeight) + EXTRA) }
}

/** Safe HTML with the query marked, also when it's not at the start of a word. */
export function markQuery(text: string, query: string) {
    const marked = highlightText(text, query)
    const start = text.toLowerCase().indexOf(query.toLowerCase())
    if (marked.includes("<mark>") || !query || start < 0) return marked

    const end = start + query.length
    const escape = (part: string) => highlightText(part, "")
    return `${escape(text.slice(0, start))}<mark>${escape(text.slice(start, end))}</mark>${escape(text.slice(end))}`
}

// OPEN ANOTHER TAB

// the search field is emptied when the tab changes, except for this
let keptSearch = ""
export const keepSearch = (query: string) => (keptSearch = query)
export function takeKeptSearch() {
    const query = keptSearch
    keptSearch = ""
    return query
}
