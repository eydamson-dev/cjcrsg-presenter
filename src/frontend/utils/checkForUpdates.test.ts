import { get } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const requestMain = vi.hoisted(() => vi.fn())
vi.mock("../IPC/main", () => ({ requestMain }))

import { activePopup, popupData, updateState } from "../stores"
import { checkForUpdates, getNewest, getUpdateData, isNewer, readNotes, receiveUpdateState } from "./checkForUpdates"

const release = (version: string, data: any = {}) => ({ tag_name: `v${version}`, draft: false, prerelease: version.includes("-"), body: `- ${version}`, ...data })
const newest = (releases: any[], current: string) => getNewest(releases, current)?.tag_name

const fetchMock = vi.fn()
const answer = (releases: any) => fetchMock.mockResolvedValue({ json: async () => releases })

beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("fetch", fetchMock)
    fetchMock.mockReset()
    requestMain.mockReset().mockResolvedValue(true)
    activePopup.set(null)
    popupData.set({})
    updateState.set(null)
})
afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe("a higher version", () => {
    it("is compared as a version, not as text", () => {
        expect(isNewer("1.10.0", "1.9.9")).toBe(true)
        expect(isNewer("1.9.9", "1.10.0")).toBe(false)
        expect(isNewer("2.0.0", "1.9.9")).toBe(true)
        expect(isNewer("v1.7.1", "1.7.0")).toBe(true)
    })

    it("is higher than its betas", () => {
        expect(isNewer("1.7.0", "1.7.0-beta.2")).toBe(true)
        expect(isNewer("1.7.0-beta.2", "1.7.0")).toBe(false)
        expect(isNewer("1.7.0-beta.2", "1.7.0-beta.1")).toBe(true)
        expect(isNewer("1.7.0-beta.10", "1.7.0-beta.9")).toBe(true)
        expect(isNewer("1.7.0-beta.1", "1.6.9")).toBe(true)
    })

    it("is not the same one, and not something without numbers", () => {
        expect(isNewer("1.7.0", "1.7.0")).toBe(false)
        expect(isNewer("1.7.0-beta.2", "1.7.0-beta.2")).toBe(false)
        expect(isNewer("", "1.7.0")).toBe(false)
        expect(isNewer("1.7.0", "")).toBe(false)
    })
})

describe("the newest release", () => {
    it("is the highest, not the first of the list", () => {
        expect(newest([release("1.6.9"), release("1.10.0"), release("1.9.9")], "1.6.0")).toBe("v1.10.0")
    })

    it("is never a draft", () => {
        expect(newest([release("1.8.0", { draft: true }), release("1.7.0")], "1.6.0")).toBe("v1.7.0")
        expect(newest([release("1.8.0", { draft: true })], "1.6.0")).toBeUndefined()
    })

    it("is a beta only for a beta", () => {
        const releases = [release("1.8.0-beta.1"), release("1.7.0")]
        expect(newest(releases, "1.6.0")).toBe("v1.7.0")
        expect(newest(releases, "1.7.0-beta.2")).toBe("v1.8.0-beta.1")
        expect(newest([release("1.7.0-beta.2"), release("1.7.0")], "1.7.0-beta.2")).toBe("v1.7.0")
    })

    it("comes with its notes", async () => {
        answer([release("1.6.9"), release("1.7.0")])
        expect(await getUpdateData("1.7.0-beta.2")).toEqual({ latestVersion: "1.7.0", changelog: "- 1.7.0", hasUpdate: true })
        expect((await getUpdateData("1.7.0")).hasUpdate).toBe(false)
        expect((await getUpdateData("1.8.0")).hasUpdate).toBe(false)
        answer([])
        expect(await getUpdateData("1.7.0")).toEqual({ latestVersion: "", changelog: "", hasUpdate: false })
    })
})

describe("the notes", () => {
    it("are lines with both line ends", () => {
        expect(readNotes("- One\r\n- Two\n\n- Three\r\n")).toEqual(["One", "Two", "Three"].map((text) => ({ text, bullet: true })))
    })

    it("keep a hyphen inside a line, and lines without a bullet", () => {
        expect(readNotes("Changes:\n- A pop-up - with a hyphen\n-5 degrees")).toEqual([
            { text: "Changes:", bullet: false },
            { text: "A pop-up - with a hyphen", bullet: true },
            { text: "-5 degrees", bullet: false }
        ])
    })

    it("can be empty", () => {
        expect(readNotes("")).toEqual([])
        expect(readNotes(undefined as any)).toEqual([])
    })
})

describe("the window", () => {
    it("opens for a higher version", async () => {
        answer([release("1.7.0")])
        await checkForUpdates("1.6.9")
        expect(get(activePopup)).toBe("new_update")
        expect(get(popupData)).toEqual({ latestVersion: "1.7.0", changelog: "- 1.7.0" })
    })

    it("does not open for the same version, or when it is downloaded already", async () => {
        answer([release("1.7.0")])
        await checkForUpdates("1.7.0")
        updateState.set({ state: "ready", version: "1.7.0" })
        await checkForUpdates("1.6.9")
        expect(get(activePopup)).toBeNull()
    })

    it("does not even look in a copy that is built from the code", async () => {
        requestMain.mockResolvedValue(false)
        await checkForUpdates("1.6.9")
        expect(fetchMock).not.toHaveBeenCalled()
        expect(get(activePopup)).toBeNull()
    })

    it("opens when the download is ready", () => {
        receiveUpdateState({ state: "downloading", done: 1, total: 2 })
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBeNull()

        receiveUpdateState({ state: "ready", version: "1.7.0" })
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBe("new_update")
        expect(get(popupData).latestVersion).toBe("1.7.0")
    })

    it("waits until other windows are closed, also one that opens the next", () => {
        activePopup.set("alert")
        receiveUpdateState({ state: "ready", version: "1.7.0" })
        activePopup.set(null)
        activePopup.set("about")
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBe("about")
        activePopup.set(null)
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBe("new_update")
    })

    it('does not open over or after "Updates", which shows it itself', () => {
        activePopup.set("update_manager")
        receiveUpdateState({ state: "ready", version: "1.7.0" })
        vi.advanceTimersByTime(1000)
        activePopup.set(null)
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBeNull()
    })

    it("opens once, and not when it was open already", () => {
        activePopup.set("new_update")
        receiveUpdateState({ state: "ready", version: "1.7.0" })
        vi.advanceTimersByTime(1000)
        activePopup.set(null)
        vi.advanceTimersByTime(1000)
        expect(get(activePopup)).toBeNull()
    })
})
