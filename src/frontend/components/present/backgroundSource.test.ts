import { writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const layer = vi.hoisted(() => ({ type: "" }))
vi.mock("../../stores", () => ({ media: writable({}), playerVideos: writable({}) }))
vi.mock("../helpers/media", () => {
    const getExtension = (path: string) => (path.includes(".") ? path.slice(path.lastIndexOf(".") + 1) : "")
    return {
        getExtension,
        getFileName: (path: string) => path.slice(path.lastIndexOf("/") + 1),
        getMediaLayerType: () => layer.type,
        getMediaStyle: () => ({}),
        getMediaType: (extension: string) => (extension === "mp4" ? "video" : extension === "mp3" ? "audio" : "image"),
        isMediaExtension: (extension: string) => ["mp4", "png"].includes(extension),
        removeExtension: (name: string) => (name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name)
    }
})

import * as stores from "../../stores"
import { getBackgroundSource } from "./backgroundSource"

const source = (id: any, item: any) => getBackgroundSource({ id, data: [item] })
const mediaOf = (id: any, item: any) => (source(id, item) as any)?.media

beforeEach(() => {
    layer.type = ""
    vi.stubGlobal("window", { api: { showFilePath: (file: any) => `/files/${file.name}` } })
    ;(stores.playerVideos as any).set({ rid: { type: "youtube", id: "abc", name: "Sea" }, site: { type: "website", id: "https://church.org", name: "" } })
})

describe("background from the selected item", () => {
    it("is a picture or video", () => {
        expect(mediaOf("media", { name: "Sky", path: "/sky.png", type: "image" })).toEqual({ path: "/sky.png", name: "Sky", type: "image" })
        expect(mediaOf("media", { path: "/sea.mp4", type: "video" })).toEqual({ path: "/sea.mp4", name: "sea", type: "video", muted: true, loop: true })
        // online, without any extension
        expect(mediaOf("media", { name: "Sky", path: "https://a.com/1", type: "image", contentProvider: "pixabay" })).toEqual({ path: "https://a.com/1", name: "Sky", type: "image" })
    })
    it("is behind the text, also if the file is set to be in front", () => {
        layer.type = "foreground"
        expect(mediaOf("media", { path: "/sky.png", type: "image" }).videoType).toBe("background")
    })
    it("is a file from the computer", () => {
        expect(mediaOf("files", { name: "sea.mp4" })).toEqual({ path: "/files/sea.mp4", name: "sea", type: "video", muted: true, loop: true })
        expect(source("files", { name: "notes.txt" })).toBe(null)
    })
    it("is an online player or website, without sound and over and over", () => {
        expect(mediaOf("player", "rid")).toEqual({ path: "rid", name: "Sea", type: "player", data: { type: "youtube", id: "abc", name: "Sea" }, muted: true, loop: true })
        expect(mediaOf("player", "site").name).toBe("https://church.org")
        expect(source("player", "missing")).toBe(null)
    })
    it("is an input", () => {
        expect(mediaOf("camera", { id: "c1", name: "Front", type: "camera", cameraGroup: "g" })).toEqual({ path: "c1", name: "Front", type: "camera", cameraGroup: "g" })
        for (const id of ["screen", "ndi", "omt", "blackmagic", "vdo"]) expect(mediaOf(id, { id: "x", name: "X" })).toEqual({ path: "x", name: "X", type: id })
    })
    it("is a color, or nothing", () => {
        expect(source("background_color", { color: "#FFFFFF" })).toEqual({ type: "color", color: "#FFFFFF" })
        expect(source("background_color", { color: null })).toEqual({ type: "none" })
    })
    it("is not something else", () => {
        expect(getBackgroundSource({ id: "media", data: [] })).toBe(null)
        expect(source("media", { path: "/folder", type: "folder" })).toBe(null)
        expect(source("overlay", { id: "x", path: "x" })).toBe(null)
    })
})
