import { get, writable } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { FileFolder } from "../../../types/Main"
import type { ShowList } from "../../../types/Show"
import { requestMain } from "../../IPC/main"
import { activeTagFilter, audioFolders, audioPlaylists, categories, drawerTabsData, effectsLibrary, media, mediaFolders, overlayCategories, overlays, scriptures, sortedShowsList, special } from "../../stores"
import { getAccess } from "../../utils/profile"
import { formatSearch, showSearch } from "../../utils/search"
import { audioExtensions, imageExtensions, videoExtensions } from "../../values/extensions"
import { keysToID, sortByName } from "../helpers/array"
import { getExtension, getFileName, getMediaType } from "../helpers/media"
import { getItems, KINDS, type ItemKind } from "../library/kinds"
import { getOpenCategory, getOpenKind } from "../library/openKind"
import { KIND_TABS } from "../library/tabButtons"
import { highlightText } from "../quicksearch/searchHighlight"

export type FoundTab = "songs" | "presentations" | "media" | "audio" | "overlays"
export type FoundItem = { id: string; type: "show" | "image" | "video" | "audio" | "overlay" | "playlist"; name: string; icon: string; kind: string; replace?: string[] }
export type FoundGroup = { tab: FoundTab; items: FoundItem[] }

const GROUPS: FoundTab[] = ["songs", "presentations", "media", "audio", "overlays"]
const LIBRARY_GROUPS = { song: "songs", presentation: "presentations" } as const
const TYPING_TIME = 200
const FOLDER_TIME = 5000
/** Folders inside the added folders, the same as when one folder is open and searched. */
export const SEARCH_DEPTH = 5
/** Many files can take longer than the usual 15 seconds. */
const MAX_READ_TIME = 120000
/** The search in the Bible needs this many letters. */
const MIN_BIBLE_LENGTH = 3

/** What the search finds outside of the open tab. The query is empty when there is nothing to look for. */
export const alsoFound = writable<{ query: string; groups: FoundGroup[]; bible: boolean; online: boolean; lyrics: boolean }>({ query: "", groups: [], bible: false, online: false, lyrics: false })

export const isSearchQuery = (searchValue: string) => formatSearch(searchValue).trim().length > 1

let latestSearch = 0
let timeout: NodeJS.Timeout | null = null
let lastPlace = ""

/** Looks in the other tabs, a moment after the last change. */
export function searchOtherTabs(openTab: string, searchValue: string) {
    const query = searchValue.trim()
    const place = `${openTab}_${getOpenKind(get(special))}_${get(drawerTabsData)[openTab]?.activeSubTab}`
    const isTyping = isSearchQuery(query) && place === lastPlace
    lastPlace = place

    latestSearch++
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => search(openTab, query), isTyping ? TYPING_TIME : 0)
}

async function search(openTab: string, query: string) {
    if (!isSearchQuery(query)) {
        if (get(alsoFound).query) alsoFound.set({ query: "", groups: [], bible: false, online: false, lyrics: false })
        return
    }

    const id = ++latestSearch
    const canOpen = (tab: string) => get(drawerTabsData)[tab]?.enabled !== false && getAccess(tab).global !== "none"
    const openData = get(drawerTabsData)[openTab]
    // the "All" list of media and audio only has the files in the folders
    const openKind = openTab === "shows" ? getOpenKind(get(special)) : null
    const isLibrary = (tab: FoundTab) => tab === "songs" || tab === "presentations"
    const lacksSome = (tab: FoundTab) => (tab === "media" || tab === "audio") && openData?.activeSubTab === "all"
    const tabs = getGroupOrder(openKind).filter((tab) => canOpen(isLibrary(tab) ? "shows" : tab) && (tab !== openTab || lacksSome(tab)))
    const bible = openTab !== "scripture" && query.length >= MIN_BIBLE_LENGTH && canOpen("scripture") && Object.keys(get(scriptures)).length > 0
    // only a line to press, nothing goes online before that
    const isOnlineOpen = openTab === "media" && openData?.activeSubTab === "online" && ["pixabay", "unsplash"].includes(openData.openedSubSubTab?.online || "")
    const online = canOpen("media") && !isOnlineOpen
    // it can end in a new song, so it needs the same as the "New song" button
    const lyrics = openKind === "song" && getAccess("shows").global !== "read"

    const found: { [key in FoundTab]?: FoundItem[] } = {}
    const show = () => alsoFound.set({ query, bible, online, lyrics, groups: getGroups(tabs, found) })

    KINDS.forEach((kind) => {
        const group = LIBRARY_GROUPS[kind]
        if (tabs.includes(group)) found[group] = findShows(query, kind, kind === openKind)
    })
    if (tabs.includes("overlays")) found.overlays = findOverlays(query)

    const folderTabs = tabs.filter((tab): tab is "media" | "audio" => tab === "media" || tab === "audio")
    const reading = folderTabs.map(readFolders)
    const findFiles = () =>
        folderTabs.forEach((tab) => {
            const isOpen = tab === openTab
            // wait for the first read of the open tab, or a favorite in a folder would show up and go away again
            const isWaiting = isOpen && folders[tab].reading && !folders[tab].time
            found[tab] = isWaiting ? [] : findTabFiles(tab, query, isOpen)
        })
    findFiles()
    show()

    // the folders can be slow, and there might be a newer search when they are read
    const isRead = await Promise.all(reading)
    if (id !== latestSearch || !isRead.includes(true)) return

    findFiles()
    show()
}

/** The order of the tabs, but when songs or presentations are open the other one is first. */
export function getGroupOrder(openKind: ItemKind | null): FoundTab[] {
    if (openKind !== "song") return GROUPS
    return ["presentations", "songs", ...GROUPS.slice(2)]
}

/** The groups in the given order, without the empty ones. */
export function getGroups(tabs: FoundTab[], found: { [key in FoundTab]?: FoundItem[] }): FoundGroup[] {
    return tabs.filter((tab) => found[tab]?.length).map((tab) => ({ tab, items: found[tab]! }))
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

/** The songs or the presentations. From the open one only what its list leaves out. */
function findShows(query: string, kind: ItemKind, isOpen: boolean): FoundItem[] {
    const access = getAccess("shows")
    const allCategories = get(categories)
    const category = getOpenCategory(get(special), get(drawerTabsData).shows?.activeSubTab, allCategories)
    const tags = get(activeTagFilter)
    // the open list already has them all
    if (isOpen && category === "all" && !tags.length) return []

    const items = getItems(kind, get(sortedShowsList), allCategories) as ShowList[]
    const list = items.filter((show) => !allCategories[show.category || ""]?.isArchive && access[show.category || ""] !== "none" && !(isOpen && isInOpenList(show, category, tags)))

    return showSearch(query, list).map((show) => ({ id: show.id, type: "show", name: show.name, icon: KIND_TABS[kind].icon, kind: "" }))
}

/** If the category and tags that are open in the library include it. */
export function isInOpenList(show: ShowList, category: string | null, tags: string[]) {
    if (tags.some((tag) => !show.quickAccess?.tags?.includes(tag))) return false
    if (category === "all") return true
    if (category === "locked") return !!show.locked
    if (category === "unlabeled") return show.category === null || !get(categories)[show.category]
    return show.category === category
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

// the same icons as in the service
const FILE_ICONS = { image: "image", video: "video", audio: "music" }

function getFile(tab: "media" | "audio", id: string, name: string): FoundItem[] {
    const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase()
    if (tab === "audio") return audioExtensions.includes(extension) ? [{ id, type: "audio", name, icon: FILE_ICONS.audio, kind: "tabs.audio" }] : []
    if (videoExtensions.includes(extension)) return [{ id, type: "video", name, icon: FILE_ICONS.video, kind: "items.video" }]
    if (imageExtensions.includes(extension)) return [{ id, type: "image", name, icon: FILE_ICONS.image, kind: "drawer.picture" }]
    return []
}

const FAVORITE_KINDS = { image: "drawer.picture_favorite", video: "drawer.video_favorite", audio: "drawer.audio_favorite" }

/**
 * The files in the folders, then favorites, sound effects and playlists, each file once.
 * The open list has the files in the folders already, so they are left out then.
 */
function findTabFiles(tab: "media" | "audio", query: string, isOpen: boolean): FoundItem[] {
    const favorites = sortByName(getFavorites(tab))
    const favoritesById = new Map(favorites.map((item) => [item.id, item]))
    const inFolders = findByName(folders[tab].files, query).map((file) => favoritesById.get(file.id) || file)

    const others = findByName(favorites, query)
    if (tab === "audio") others.push(...findByName(sortByName(getSoundEffects()), query), ...findPlaylists(query))

    const listed = new Set(inFolders.map(({ id }) => id))
    const extra = others.filter(({ id }) => {
        if (listed.has(id)) return false
        listed.add(id)
        return true
    })

    return isOpen ? extra : [...inFolders, ...extra]
}

function getFavorites(tab: "media" | "audio"): FoundItem[] {
    return Object.entries(get(media)).flatMap(([path, { favourite, audio }]): FoundItem[] => {
        if (favourite !== true || (audio === true) !== (tab === "audio")) return []
        const type = tab === "audio" ? "audio" : getMediaType(getExtension(path))
        if (type !== "image" && type !== "video" && type !== "audio") return []
        if (tab === "media" && type === "audio") return []
        return [{ id: path, type, name: getFileName(path), icon: FILE_ICONS[type], kind: FAVORITE_KINDS[type] }]
    })
}

/** By the name they are given in the sound effects. */
function getSoundEffects(): FoundItem[] {
    return get(effectsLibrary).map(({ path, name }) => ({ id: path, type: "audio", name, icon: "effect", kind: "drawer.sound_effect" }))
}

function findPlaylists(query: string): FoundItem[] {
    return findByName(sortByName(keysToID(get(audioPlaylists))), query).map(({ id, name, songs }) => {
        const count = songs?.length || 0
        return { id, type: "playlist", name, icon: "playlist", kind: count === 1 ? "drawer.playlist_song" : "drawer.playlist_songs", replace: [String(count)] }
    })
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
