import { get } from "svelte/store"
import type { TrimmedShows } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { activeShow, categories, drawerTabsData, loadedState, saved, shows, showsCache, special } from "../../stores"
import { isSyncing } from "../../utils/cloudSync"
import { wait, waitForStore } from "../../utils/common"
import { save } from "../../utils/save"
import { history } from "../helpers/history"
import { getCategoryKind, getItemKind, getOtherKind, isBuiltInCategory, isRead, type ItemKind } from "./kinds"
import { isOnScreen, loadAll, toHistoryData } from "./moveItems"
import { getOpenKind, openCategory } from "./openKind"
import { createSecond, getSecondId } from "./secondCategory"

// An own category is for songs or for presentations. One from before that, or from an import, can have both.
// It keeps one kind, and the items of the other kind go to a second category with the same name.

/** The kind the category gets, and the items that go to the second one. */
export type Split = { id: string; kind: ItemKind; secondId: string | null; items: string[] }

/** What has to change. It's empty when every category has its kind, and only items of that kind. */
export function planSplits($shows: TrimmedShows, $categories: Categories): Split[] {
    const itemsById: { [key: string]: { [key in ItemKind]: string[] } } = {}
    Object.entries($shows).forEach(([id, item]) => {
        if (!item?.category || !$categories[item.category]) return
        const items = (itemsById[item.category] ??= { song: [], presentation: [] })
        items[getItemKind(item, $categories)].push(id)
    })

    return Object.keys($categories).flatMap((id): Split[] => {
        if (!$categories[id] || isBuiltInCategory(id)) return []

        const { song, presentation } = itemsById[id] || { song: [], presentation: [] }
        const isDone = !!$categories[id].kind
        const isOneKind = !song.length !== !presentation.length

        let kind = getCategoryKind(id, $categories)
        if (!isDone && isOneKind) kind = song.length ? "song" : "presentation"
        // not decided by the items, so two computers with the same data do the same
        if (!kind) kind = "presentation"

        const items = kind === "song" ? presentation : song
        if (isDone && !items.length) return []

        const isEmpty = !song.length && !presentation.length
        const secondId = items.length || isEmpty ? getSecondId(id, getOtherKind(kind), $categories) : null
        return [{ id, kind, secondId, items }]
    })
}

// RUN

/** Few enough for the memory. FreeShow starts over at 100. */
const MAX_LOADED = 50

/** False if it could not finish now. It can stop anywhere and be done again: the kind of the first category is set last. */
async function split(splits: Split[]): Promise<boolean> {
    splits.forEach(({ id, kind, secondId }) => secondId && createSecond(id, secondId, getOtherKind(kind)))
    // the outputs must know the new categories before an item is in one
    if (splits.some(({ items }) => items.length)) await wait(200)

    const isFinished = await moveItems(splits.flatMap(({ id: from, secondId, items }) => items.map((id) => ({ id, from, category: secondId! }))))
    if (!isFinished) return false

    const openId = get(drawerTabsData).shows?.activeSubTab
    const withoutKind = splits.filter(({ id }) => get(categories)[id] && !get(categories)[id].kind)
    if (withoutKind.length) {
        categories.update((a) => {
            withoutKind.forEach(({ id, kind }) => (a[id] = { ...a[id], kind }))
            return a
        })
    }

    // keep the category with this name open
    const open = splits.find(({ id, secondId }) => id === openId && secondId)
    if (open && open.kind !== getOpenKind(get(special))) openCategory(open.secondId!)
    return true
}

type Move = { id: string; from: string; category: string }

async function moveItems(moves: Move[]): Promise<boolean> {
    let loaded: string[] = []

    for (let i = 0; i < moves.length; i += MAX_LOADED) {
        if (loaded.length && !(await saveAndUnload(loaded))) return false
        if (isSyncing) return false

        const batch = moves.slice(i, i + MAX_LOADED)
        loaded = batch.map(({ id }) => id).filter((id) => !get(showsCache)[id])
        await loadAll(batch.map(({ id }) => id).filter((id) => get(shows)[id]))
        changeCategories(batch)
    }
    return true
}

function changeCategories(moves: Move[]) {
    // it can be changed or deleted in the meantime
    const wanted = moves.filter(({ id, from, category }) => {
        const item = get(showsCache)[id] || get(shows)[id]
        return get(shows)[id] && item.category === from && getItemKind(item, get(categories)) === getCategoryKind(category, get(categories))
    })

    const data = wanted.flatMap(({ id, category }) => {
        const show = get(showsCache)[id]
        if (!show) return []
        // a bit newer than the same item on another computer, but older than any change made there
        const timestamps = { ...show.timestamps, modified: (show.timestamps?.modified || show.timestamps?.created || 0) + 1 }
        return [{ id, show: toHistoryData(show, { category, timestamps }) }]
    })
    // the normal way to change a category, but it can't be undone
    if (data.length) history({ id: "SHOWS", save: false, newData: { replace: true, keepCache: true, data }, location: { page: "drawer" } })

    // the file can't be read, so there is only the list
    const unreadable = wanted.filter(({ id }) => !get(showsCache)[id])
    if (!unreadable.length) return
    shows.update((a) => {
        unreadable.forEach(({ id, category }) => (a[id] = { ...a[id], category }))
        return a
    })
}

/** Writes the files, then takes the items out of the memory again. */
async function saveAndUnload(ids: string[]): Promise<boolean> {
    const before = new Map(ids.map((id) => [id, JSON.stringify(get(showsCache)[id])]))
    saved.set(false)
    await save()
    await waitForStore(saved, (isSaved) => !!isSaved, 20000)
    if (!get(saved)) return false

    showsCache.update((a) => {
        ids.forEach((id) => {
            const isUsed = get(activeShow)?.id === id || isOnScreen(id)
            if (!isUsed && JSON.stringify(a[id]) === before.get(id)) delete a[id]
        })
        return a
    })
    return true
}

// WHEN

const WAIT = 1500
const TRY_AGAIN = 10000

let timeout: NodeJS.Timeout | null = null
let isRunning = false
let lastPlan = ""

/** Checks the categories now, and each time they or the items change: after a sync, a restored backup, an import... */
export function keepCategoriesSplit() {
    shows.subscribe(() => check())
    categories.subscribe(() => check())
}

function check(time = WAIT) {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(run, time)
}

async function run() {
    timeout = null
    if (!isReady(get(shows), get(loadedState))) return
    if (isRunning || isSyncing) return check(TRY_AGAIN)

    const splits = planSplits(get(shows), get(categories))
    if (!splits.length) {
        lastPlan = ""
        return
    }

    // don't go on forever with an item that can't be moved
    const plan = JSON.stringify(splits)
    if (plan === lastPlan) return
    lastPlan = plan

    isRunning = true
    let isFinished = false
    try {
        isFinished = await split(splits)
    } catch (err) {
        console.error("Could not split the categories:", err)
    }
    isRunning = false

    if (isFinished) return
    lastPlan = ""
    check(TRY_AGAIN)
}

/** The kind of every item must be known, or some would end up in the wrong category. */
export function isReady($shows: TrimmedShows, $loadedState: string[]) {
    if (!$loadedState.includes("synced_settings") || !$loadedState.includes("shows")) return false
    return Object.values($shows).every((item) => !item || isRead(item))
}
