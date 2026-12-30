import { describe, expect, it } from "vitest"
import type { BackgroundSource } from "./backgroundSource"
import { changeBackgrounds, changeBackgroundStyle, getShownBackgrounds, getUnlockedIndexes, keepSongBackground } from "./slideBackgrounds"

const picture = (path: string): BackgroundSource => ({ type: "media", media: { path, name: path, type: "image" } })
const NEW = picture("new")
const COLOR: BackgroundSource = { type: "color", color: "#1862AB" }
const NONE: BackgroundSource = { type: "none" }

const clear = () => ({ slideActions: [{ id: "x", triggers: ["clear_background"], actionValues: { clear_background: {} } }] })
const slide = (data: any = {}) => ({ group: "", color: null, settings: {}, notes: "", items: [], ...data })
const MEDIA = { m1: { path: "one" }, m2: { path: "two" }, once: { path: "once", loop: false }, front: { path: "front", videoType: "foreground" } }

/** Every layout slide is an id, or the id with its data. */
function makeShow(layoutSlides: any[], slides: any = {}, layouts: any = {}): any {
    const list = layoutSlides.map((a) => (typeof a === "string" ? { id: a } : a))
    const all = Object.fromEntries(list.map(({ id }) => [id, slide()]))
    return { media: structuredClone(MEDIA), slides: { ...all, ...slides }, layouts: { main: { name: "", notes: "", slides: list }, ...layouts } }
}

const shown = (show: any, layoutId = "main") => getShownBackgrounds(show, layoutId).map((a) => a?.path || null)
const own = (show: any, layoutId = "main") => show.layouts[layoutId].slides.map((a: any) => (a.background ? show.media[a.background].path : null))
const clears = (show: any) => show.layouts.main.slides.map((a: any) => !!a.actions?.slideActions?.some((b: any) => b.triggers.includes("clear_background")))
const change = (show: any, indexes: number[], source: BackgroundSource) => changeBackgrounds(show, "main", indexes, source) as any

describe("what a slide shows", () => {
    it("continues until there is another one, or it is cleared", () => {
        expect(shown(makeShow(["a", { id: "b", background: "m1" }, "c", { id: "d", background: "m2" }, { id: "e", actions: clear() }, "f"]))).toEqual([null, "one", "one", "two", null, null])
    })
    it("does not continue when it is played once or in front", () => {
        expect(shown(makeShow([{ id: "a", background: "once" }, "b", { id: "c", background: "front" }, "d"]))).toEqual(["once", null, "front", null])
    })
    it("skips disabled slides", () => {
        expect(shown(makeShow([{ id: "a", background: "m1" }, { id: "b", background: "m2", disabled: true }, "c"]))).toEqual(["one", "two", "one"])
    })
    it("uses the picture of the slide itself only there", () => {
        expect(shown(makeShow([{ id: "a", background: "m1" }, "b", "c"], { b: slide({ settings: { backgroundImage: "/x/img.png" } }) }))).toEqual(["one", "/x/img.png", "one"])
    })
})

describe("change a picture", () => {
    const show = () => makeShow([{ id: "a", background: "m1" }, "b", "c", "d"])

    it("on the first slide", () => {
        const result = change(show(), [0], NEW)
        expect(shown(result)).toEqual(["new", "one", "one", "one"])
        expect(own(result)).toEqual(["new", "one", null, null])
    })
    it("on a slide in the middle", () => {
        const result = change(show(), [1], NEW)
        expect(shown(result)).toEqual(["one", "new", "one", "one"])
        expect(own(result)).toEqual(["one", "new", "one", null])
    })
    it("on the last slide", () => {
        const result = change(show(), [3], NEW)
        expect(shown(result)).toEqual(["one", "one", "one", "new"])
        expect(own(result)).toEqual(["one", null, null, "new"])
    })
    it("on several slides", () => {
        const result = change(show(), [1, 2], NEW)
        expect(shown(result)).toEqual(["one", "new", "new", "one"])
        expect(own(result)).toEqual(["one", "new", null, "one"])
        expect(shown(change(show(), [0, 2], NEW))).toEqual(["new", "one", "new", "one"])
    })
    it("on all slides, with only one of its own", () => {
        const result = change(makeShow([{ id: "a", background: "m1" }, { id: "b", actions: clear() }, { id: "c", background: "once" }, "d"]), [0, 1, 2, 3], NEW)
        expect(own(result)).toEqual(["new", null, null, null])
        expect(clears(result)).toEqual([false, false, false, false])
        expect(shown(result)).toEqual(["new", "new", "new", "new"])
    })
    it("on no slide", () => {
        expect(change(show(), [], NEW)).toEqual(show())
        expect(change(show(), [9], NEW)).toEqual(show())
    })
    it("clears the next slide if it had none", () => {
        const result = change(makeShow(["a", "b", "c"]), [0], NEW)
        expect(shown(result)).toEqual(["new", null, null])
        expect(clears(result)).toEqual([false, true, false])
    })
    it("uses the one that already continues", () => {
        const result = change(makeShow([{ id: "a", background: "m1" }, { id: "b", background: "m2" }, "c"]), [1, 2], picture("one"))
        expect(own(result)).toEqual(["one", null, null])
    })
    it("keeps the other actions of a slide", () => {
        const actions = {
            slideActions: [
                { id: "1", triggers: ["clear_background", "next"] },
                { id: "2", triggers: ["start"] }
            ]
        }
        const result = change(
            makeShow([
                { id: "a", background: "m1" },
                { id: "b", actions }
            ]),
            [1],
            NEW
        )
        expect(result.layouts.main.slides[1].actions.slideActions.map((a: any) => a.triggers)).toEqual([["next"], ["start"]])
    })
    it("does not reuse the same file when it is played once, or when a template added it", () => {
        const base = makeShow(["a"])
        base.media = { x: { path: "new", loop: false }, y: { path: "new", fromTemplate: true } }
        const result = change(base, [0], NEW)
        expect(["x", "y"]).not.toContain(result.layouts.main.slides[0].background)
        expect(shown(result)).toEqual(["new"])
    })
    it("keeps the color, and does not change the show it gets", () => {
        const base = makeShow(["a"], { a: slide({ settings: { color: "red" } }) })
        const before = structuredClone(base)
        expect(change(base, [0], NEW).slides.a.settings).toEqual({ color: "red", ownBackground: true })
        expect(base).toEqual(before)
    })
})

describe("a color or no background", () => {
    it("removes the picture there, and the others keep theirs", () => {
        const result = change(makeShow([{ id: "a", background: "m1" }, "b", "c"]), [1], COLOR)
        expect(shown(result)).toEqual(["one", null, "one"])
        expect([result.slides.a.settings.color, result.slides.b.settings.color]).toEqual([undefined, "#1862AB"])
    })
    it("clears only once for the whole song, also the one of the song before", () => {
        const result = change(makeShow([{ id: "a", background: "m1" }, { id: "b", background: "m2" }, "c"]), [0, 1, 2], NONE)
        expect(shown(result)).toEqual([null, null, null])
        expect(clears(result)).toEqual([true, false, false])
    })
    it("removes the color with no background", () => {
        expect(change(makeShow(["a"], { a: slide({ settings: { color: "red" } }) }), [0], NONE).slides.a.settings).toEqual({ ownBackground: true })
    })
    it("can be changed back to a picture", () => {
        const result = change(change(makeShow(["a", "b"]), [0, 1], COLOR), [0, 1], NEW)
        expect(shown(result)).toEqual(["new", "new"])
        expect(clears(result)).toEqual([false, false])
    })
})

describe("the style of a background", () => {
    const style = (show: any, layoutId = "main") => getShownBackgrounds(show, layoutId).map((a) => a?.style || null)
    const restyle = (show: any, indexes: number[], change: any) => changeBackgroundStyle(show, "main", indexes, change) as any
    const DIM = { dim: 40 }

    it("changes on 2 of 4 slides, and the others keep theirs", () => {
        const base = makeShow([{ id: "a", background: "m1" }, "b", "c", "d"])
        const before = structuredClone(base)
        const result = restyle(base, [1, 2], DIM)
        expect(style(result)).toEqual([null, DIM, DIM, null])
        expect(shown(result)).toEqual(["one", "one", "one", "one"])
        expect(base).toEqual(before)
    })
    it("is added to different pictures, which stay different", () => {
        const result = restyle(makeShow([{ id: "a", background: "m1" }, "b", { id: "c", background: "m2" }, { id: "d", actions: clear() }]), [0, 1, 2, 3], DIM)
        expect(shown(result)).toEqual(["one", "one", "two", null])
        expect(style(result)).toEqual([DIM, DIM, DIM, null])
        expect(own(result)).toEqual(["one", null, "two", null])
    })
    it("keeps what each picture had, and only changes this", () => {
        const base = makeShow([
            { id: "a", background: "m1" },
            { id: "b", background: "m2" }
        ])
        base.media.m1.style = { blur: 5 }
        expect(style(restyle(base, [0, 1], DIM))).toEqual([{ ...DIM, blur: 5 }, DIM])
    })
    it("leaves nothing behind while a slider moves, or when it is back to normal", () => {
        let show = makeShow([{ id: "a", background: "m1" }, "b"])
        const count = Object.keys(show.media).length
        for (let dim = 1; dim <= 20; dim++) show = restyle(show, [0, 1], { dim })
        expect(style(show)).toEqual([{ dim: 20 }, { dim: 20 }])
        expect(Object.keys(show.media)).toHaveLength(count)

        show = restyle(show, [0, 1], { dim: 0 })
        expect(Object.values<any>(show.media).some((a) => "style" in a)).toBe(false)
        expect(Object.keys(show.media)).toHaveLength(count)
    })
    it("keeps the picture that another arrangement uses", () => {
        const other = { other: { name: "", notes: "", slides: [{ id: "a", background: "m1" }] } }
        const result = restyle(makeShow([{ id: "a", background: "m1" }], {}, other), [0], DIM)
        expect([style(result), style(result, "other")]).toEqual([[DIM], [null]])
    })
    it("is not used for another picture, or when the same one is chosen again", () => {
        const styled = restyle(makeShow([{ id: "a", background: "m1" }, "b"]), [0, 1], DIM)
        expect(style(change(styled, [0, 1], NEW))).toEqual([null, null])
        expect(style(change(styled, [0], picture("one")))).toEqual([null, DIM])
    })
    it("belongs to the song when a template added the picture, or when it is on the slide itself", () => {
        const base = makeShow([{ id: "a", background: "m1" }, "b"], { b: slide({ settings: { backgroundImage: "/x/img.png" } }) })
        base.media.m1.fromTemplate = true
        const result = restyle(base, [0, 1], DIM)
        expect(shown(result)).toEqual(["one", "/x/img.png"])
        expect(style(result)).toEqual([DIM, DIM])
        expect(Object.values<any>(result.media).some((a) => a.fromTemplate)).toBe(false)
    })
    it("has loop only for a video, on each of its slides", () => {
        const base = makeShow([{ id: "a", background: "m1" }, "b", { id: "c", background: "m2" }])
        base.media.m1 = { path: "/sea.MP4" }
        base.media.m2 = { path: "/sea.png" }
        const once = restyle(base, [0, 1, 2], { loop: false })
        expect(shown(once)).toEqual(["/sea.MP4", "/sea.MP4", "/sea.png"])
        expect(getShownBackgrounds(once, "main").map((a) => a?.loop)).toEqual([false, false, undefined])
        expect(own(restyle(once, [0, 1, 2], { loop: true }))).toEqual(["/sea.MP4", null, "/sea.png"])
    })
    it("is nothing without a background", () => {
        expect(restyle(makeShow(["a", "b"]), [0, 1], DIM)).toBe(null)
    })
})

describe("child slides", () => {
    const show = () => makeShow([{ id: "a", background: "m1" }, "d"], { a: slide({ children: ["b", "c"] }), b: slide({ group: null }), c: slide({ group: null }) })

    it("stores it in the parent", () => {
        const result = change(show(), [1], NEW)
        expect(shown(result)).toEqual(["one", "new", "one", "one"])
        expect(Object.keys(result.layouts.main.slides[0].children)).toEqual(["b", "c"])
    })
    it("clears a child slide", () => {
        expect(shown(change(show(), [2], NONE))).toEqual(["one", "one", null, "one"])
    })
})

describe("slides that are used more than once", () => {
    it("changes only that place", () => {
        const result = change(makeShow([{ id: "a", background: "m1" }, "b", "a", "b"]), [1], NEW)
        expect(shown(result)).toEqual(["one", "new", "one", "one"])
    })
    it("changes a color everywhere, as it is stored in the slide", () => {
        const result = change(makeShow(["a", "b", "a"]), [0], COLOR)
        expect(result.slides.a.settings.color).toBe("#1862AB")
        expect(result.slides.b.settings.color).toBe(undefined)
    })
    it("keeps the picture of the slide itself in the other places", () => {
        const layouts = { other: { name: "", notes: "", slides: [{ id: "a" }, { id: "b" }] } }
        const show = makeShow(["a", "b", "a"], { a: slide({ settings: { backgroundImage: "/img.png" } }) }, layouts)
        for (const source of [NEW, NONE, COLOR]) {
            const result = change(show, [0], source)
            expect(shown(result)).toEqual([source === NEW ? "new" : null, null, "/img.png"])
            expect(shown(result, "other")).toEqual(["/img.png", null])
        }
        expect(change(show, [0], NEW).layouts.other).toEqual(show.layouts.other)
    })
})

it("leaves out locked slides", () => {
    const show = makeShow(["a", "d", "e"], { a: slide({ locked: true, children: ["b"] }), b: slide({ group: null }), d: slide({ locked: true }) })
    expect(getUnlockedIndexes(show, "main", "all")).toEqual([3])
    expect(getUnlockedIndexes(show, "main", [0, 3])).toEqual([3])
})

describe("another order of a song", () => {
    const slides = makeShow(["a", "b", "c"]).slides
    const keep = (old: any[], next: any[], showSlides: any = slides) => keepSongBackground(old, next, showSlides) as any[]
    const shownAfter = (list: any[], showSlides: any = slides) => shown({ media: MEDIA, slides: showSlides, layouts: { main: { slides: list } } })

    it("keeps the background on the first slide", () => {
        const [a, b] = [{ id: "a", background: "m1" }, { id: "b" }]
        expect(keep([a, b], [b, a])).toEqual([{ id: "b", background: "m1" }, { id: "a" }])
    })
    it("keeps it cleared from the first slide", () => {
        const [a, b] = [{ id: "a", actions: clear() }, { id: "b" }]
        const show = makeShow([])
        show.layouts.main.slides = keep([a, b], [b, a])
        expect(clears(show)).toEqual([true, false])
    })
    it("gives a new part the video that is played once on all of them", () => {
        const [a, b] = [
            { id: "a", background: "once" },
            { id: "b", background: "once" }
        ]
        expect(keepSongBackground([a, b], [a, b, { id: "c" }], slides, slides, MEDIA).map((x) => x.background)).toEqual(["once", "once", "once"])
        expect(keepSongBackground([a], [a, { id: "c" }], slides, slides, MEDIA).map((x) => x.background)).toEqual(["once", "once"])
    })
    it("leaves it alone when the slides have different ones", () => {
        const [a, b] = [
            { id: "a", background: "m1" },
            { id: "b", background: "m2" }
        ]
        expect(keep([a, b], [b, a])).toEqual([b, a])
        const disabled = { ...a, disabled: true }
        expect(keep([disabled, b], [b, disabled])).toEqual([b, disabled])
    })
    it("keeps it when the first slide was disabled after it was chosen", () => {
        const [a, b, c] = [{ id: "a", background: "m1", disabled: true }, { id: "b" }, { id: "c" }]
        expect(shownAfter(keep([a, b, c], [c, a, b]))).toEqual(["one", "one", "one"])
        expect(shownAfter(keep([a, b, c], [a, c, b]))).toEqual(["one", "one", "one"])
    })
    it("keeps it when the first slide was disabled before it was chosen", () => {
        const chosen = change(makeShow([{ id: "a", disabled: true }, "b", "c"]), [0, 1, 2], NEW)
        const [a, b, c] = chosen.layouts.main.slides
        expect([!!a.background, !!b.background, !!c.background]).toEqual([true, true, false])

        const result = keep([a, b, c], [c, a, b])
        expect(result.map((data) => !!data.background)).toEqual([true, false, false])
        const moved = keep(
            result,
            [a, c, b].map((data) => result.find((r) => r.id === data.id))
        )
        expect(moved.map((data) => !!data.background)).toEqual([true, true, false])
    })
    it("keeps no background when the first slide is disabled", () => {
        const chosen = change(makeShow([{ id: "a", disabled: true }, "b", "c"]), [0, 1, 2], NONE)
        const [a, b, c] = chosen.layouts.main.slides
        const show = makeShow([])
        show.layouts.main.slides = keep([a, b, c], [c, a, b])
        expect(clears(show)).toEqual([true, false, false])
    })
    it("counts the slides of a part", () => {
        const parts = makeShow(["a", "d"], { a: slide({ children: ["b"] }), b: slide({ group: null }) }).slides
        const chosen = change(makeShow([{ id: "a", disabled: true }, "d"], parts), [0, 1, 2], NEW)
        const [a, d] = chosen.layouts.main.slides

        const result = keepSongBackground([a, d], [d, a], parts) as any[]
        expect([!!result[0].background, !!result[1].background, !!result[1].children?.b?.background]).toEqual([true, false, false])
    })
})

/** The same rules as "updateOut" in showActions.ts, written the way they are there. */
function getOutput(show: any, index: number) {
    const layout = show.layouts.main.slides.flatMap((data: any) => [{ id: data.id, data }, ...(show.slides[data.id].children || []).map((id: string) => ({ id, data: data.children?.[id] || {} }))])
    let background = layout[index].data.background || null
    const image = show.slides[layout[index].id].settings.backgroundImage
    if (!background && image) return image
    if (!background) {
        layout.forEach((a: any, i: number) => {
            if (i > index || a.data.disabled) return
            if (a.data.actions?.slideActions?.some((b: any) => b.triggers.includes("clear_background"))) background = null
            else if (a.data.background) background = a.data.background
            const media = show.media[a.data.background || ""]
            if (media && (media.loop === false || media.videoType === "foreground")) background = null
        })
    }
    return show.media[background || ""]?.path || null
}

describe("any arrangement", () => {
    // always the same numbers, so a failure can be repeated
    let seed = 7
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max

    function randomData() {
        const data: any = {}
        const kind = random(8)
        if (kind < 3) data.background = ["m1", "m2", "once", "front"][random(4)]
        else if (kind === 3) data.actions = clear()
        if (random(12) === 0 && !data.actions) data.disabled = true
        return data
    }

    it("shows the new one on the chosen slides, and the old one on all others", () => {
        for (let round = 0; round < 3000; round++) {
            const layoutSlides = Array.from({ length: 1 + random(7) }, () => {
                const id = "abc"[random(3)]
                return { id, ...randomData(), ...(id === "a" ? { children: { x: randomData() } } : {}) }
            })
            const image = { settings: { backgroundImage: "/img.png" } }
            const slides = { a: slide({ children: ["x"] }), b: slide(random(4) ? {} : image), c: slide(), x: slide({ group: null, ...(random(6) ? {} : image) }) }
            const show = makeShow(layoutSlides, slides)

            const before = shown(show)
            const indexes = before.map((_, i) => i).filter(() => random(2))
            const source = [NEW, COLOR, NONE][random(3)]
            const result = change(show, indexes, source)

            // a disabled slide can't be cleared, as its actions are skipped
            const disabled = layoutSlides.flatMap((a) => (a.id === "a" ? [a.disabled, a.children!.x.disabled] : [a.disabled]))
            const wanted = before.map((path, i) => (indexes.includes(i) ? (source === NEW ? "new" : null) : path))
            const visible = (list: any[]) => list.map((path, i) => (disabled[i] ? "disabled" : path))
            expect(before).toEqual(before.map((_, i) => getOutput(show, i)))
            expect(shown(result)).toEqual(before.map((_, i) => getOutput(result, i)))
            expect(visible(shown(result)), JSON.stringify({ show, indexes, source })).toEqual(visible(wanted))
        }
    })
})
