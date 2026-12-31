import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { canGoBack, canGoNext, CommandQueue, effectsLeft, FileWatch, findMonitorName, getSeenSlides, getShowDisplay, readSlides, readState, toLine, type PowerPointStat } from "./powerPointState"

const laptop = { id: 1, internal: true, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
const projector = { id: 2, bounds: { x: 1920, y: 0, width: 1280, height: 720 } }
const singers = { id: 3, bounds: { x: -1280, y: 0, width: 1280, height: 720 } }
const app = { x: 100, y: 100, width: 1500, height: 900 }
const output = (bounds: any, isOn = true, isStage = false) => ({ bounds, isOn, isStage })

describe("the monitor for PowerPoint", () => {
    it("is none with one monitor, so it never covers the app", () => {
        expect(getShowDisplay([laptop], app, [output(laptop.bounds)])).toBeNull()
    })

    it("is the one of the output with two monitors", () => {
        expect(getShowDisplay([laptop, projector], app, [output(projector.bounds)])).toBe(projector)
    })

    it("is none when the output is off", () => {
        expect(getShowDisplay([laptop, projector], app, [output(projector.bounds, false)])).toBeNull()
        expect(getShowDisplay([laptop, projector], app, [])).toBeNull()
    })

    it("is none when the output is on the monitor of the app", () => {
        expect(getShowDisplay([laptop, projector], { ...app, x: 1950 }, [output(projector.bounds)])).toBeNull()
    })

    it("is none when the monitors show the same", () => {
        const mirror = { id: 2, bounds: { ...laptop.bounds } }
        expect(getShowDisplay([laptop, mirror], app, [output(mirror.bounds)])).toBeNull()
    })

    it("is never the one of the singers", () => {
        const displays = [singers, laptop, projector]
        expect(getShowDisplay(displays, app, [output(singers.bounds, true, true), output(projector.bounds)])).toBe(projector)
        expect(getShowDisplay(displays, app, [output(singers.bounds, true, true)])).toBeNull()
    })
})

describe("the name of a monitor", () => {
    const list = "\\\\.\\DISPLAY1 {X=0,Y=0,Width=1920,Height=1080}\r\n\\\\.\\DISPLAY2 {X=-1280,Y=-20,Width=1280,Height=720}\r\n"

    it("is found by its place, also when it is a point off", () => {
        expect(findMonitorName(list, { x: -1280, y: -20, width: 1280, height: 720 })).toBe("\\\\.\\DISPLAY2")
        expect(findMonitorName(list, { x: 1, y: 0, width: 1919, height: 1080 })).toBe("\\\\.\\DISPLAY1")
    })

    it("is empty when no monitor is there", () => {
        expect(findMonitorName(list, { x: 1920, y: 0, width: 1280, height: 720 })).toBe("")
        expect(findMonitorName("", { x: 0, y: 0, width: 1920, height: 1080 })).toBe("")
    })
})

describe("Next and Back", () => {
    const at = (position: number, click = 0, clicks = 0, atEnd?: boolean): PowerPointStat => ({ state: "running", position, slides: 8, click, clicks, atEnd })

    it("goes on at the last slide as long as it has effects", () => {
        expect(canGoNext(at(8, 0, 2, false))).toBe(true)
        expect(canGoNext(at(8, 2, 2, true))).toBe(false)
        expect(canGoNext(at(8, 0, 0, true))).toBe(false)
    })

    it("ends before slides that are hidden, and never when the show starts over", () => {
        expect(canGoNext(at(6, 0, 0, true))).toBe(false)
        expect(canGoNext(at(8, 0, 0, false))).toBe(true)
    })

    it("goes by the numbers when the end is not known, as on a Mac", () => {
        expect(canGoNext(at(7))).toBe(true)
        expect(canGoNext(at(8))).toBe(false)
        expect(canGoNext(at(8, 1, 2))).toBe(true)
        expect(canGoNext({ state: "viewing", position: 8, slides: 8 })).toBe(false)
    })

    it("does not go back at the first press", () => {
        expect(canGoBack(at(1, 0, 2))).toBe(false)
        expect(canGoBack(at(1, 1, 2))).toBe(true)
        expect(canGoBack(at(2))).toBe(true)
    })

    it("does nothing without a show", () => {
        const closed = { state: "closed", position: 3, slides: 8 }
        for (const stat of [null, undefined, closed]) expect([canGoNext(stat), canGoBack(stat)]).toEqual([false, false])
    })

    it("counts the presses that are left", () => {
        expect(effectsLeft(at(3, 0, 2))).toBe(2)
        expect(effectsLeft(at(3, 3, 2))).toBe(0)
        expect(effectsLeft(null)).toBe(0)
    })
})

describe("a file that is changed", () => {
    it("is new when it stays the same for one look", () => {
        const file = new FileWatch("1")
        expect(["1", "1", "2", "3", "3", "3"].map((version) => file.isChanged(version))).toEqual([false, false, false, false, true, true])
        file.shows("3")
        expect(file.isChanged("3")).toBe(false)
    })

    it("is not new while it is gone or empty", () => {
        const file = new FileWatch("1")
        expect(["", "", "1", "1"].map((version) => file.isChanged(version))).toEqual([false, false, false, false])
    })

    it("is tried again later when it could not be opened, and at once when it was changed again", () => {
        const file = new FileWatch("1")
        file.isChanged("2", 0)
        expect(file.isChanged("2", 1000)).toBe(true)
        file.couldNotShow("2", 1000)
        expect([2000, 5999, 6000].map((now) => file.isChanged("2", now))).toEqual([false, false, true])
        file.isChanged("3", 2000)
        expect(file.isChanged("3", 3000)).toBe(true)
    })

    it("has its slide and the next one that is not hidden read first", () => {
        const isHidden = (id: number) => id === 12
        expect(getSeenSlides([10, 11, 12, 13], 2, isHidden)).toEqual([11, 13])
        expect(getSeenSlides([10, 11], 2, isHidden)).toEqual([11])
        expect(getSeenSlides([], 1, isHidden)).toEqual([])
    })
})

describe("an answer", () => {
    it("tells where the show is", () => {
        expect(readState({ running: true, name: "a.pptx", state: 1, slides: 8, position: 3, click: 1, clicks: 2, atEnd: false })).toEqual({ state: "running", position: 3, slides: 8, click: 1, clicks: 2, atEnd: false })
    })

    it("tells that the show was closed", () => {
        for (const answer of [{ running: false }, { error: "not-running" }, { error: "no-powerpoint" }]) expect(readState(answer)?.state).toBe("closed")
    })

    it("says nothing when it is broken or PowerPoint was busy", () => {
        for (const answer of [null, undefined, {}, { error: "failed" }, { error: "broken" }, { running: true }, { running: true, position: "3", slides: 8 }]) expect(readState(answer)).toBeNull()
    })

    it("has the slides of a file", () => {
        expect(readSlides({ slides: [{ image: "1.png", title: "One", notes: "", hidden: true, id: 256 }, { image: "2.png" }] })).toEqual({
            slides: [
                { picture: "1.png", title: "One", notes: "", hidden: true, id: 256 },
                { picture: "2.png", title: "", notes: "", hidden: false }
            ]
        })
        expect(readSlides({ slides: [] })).toEqual({ slides: [] })
    })

    it("says why there are no slides", () => {
        expect(readSlides({ error: "no-file" })).toEqual({ error: "missing" })
        for (const answer of [null, {}, { slides: [{}] }, { error: "cannot-open" }]) expect(readSlides(answer)).toEqual({ error: "failed" })
    })
})

describe("the commands", () => {
    let written: any[] = []
    let gaveUp = 0
    let queue: CommandQueue

    beforeEach(() => {
        vi.useFakeTimers()
        written = []
        gaveUp = 0
        queue = new CommandQueue(
            (line) => written.push(JSON.parse(line)),
            () => gaveUp++
        )
    })
    afterEach(() => vi.useRealTimers())

    const sent = () => written.map((a) => a.command)

    it("are sent one at a time, and none is lost", async () => {
        const first = queue.send({ command: "NEXT" })
        const second = queue.send({ command: "NEXT" })
        expect(sent()).toEqual(["NEXT"])

        queue.receive('{"position":2}\r\n')
        expect(sent()).toEqual(["NEXT", "NEXT"])
        queue.receive('{"position":3}\r\n')
        expect([await first, await second]).toEqual([{ position: 2 }, { position: 3 }])
        expect(queue.isIdle).toBe(true)
    })

    it("only have ASCII in them", () => {
        const line = toLine({ command: "START", path: "C:\\தமிழ் 🎹\n.pptx" })
        expect(line).toMatch(/^[\x20-\x7e]+\n$/)
        expect(JSON.parse(line).path).toBe("C:\\தமிழ் 🎹\n.pptx")
    })

    it("get an answer that comes in pieces, or two at once", async () => {
        const first = queue.send({ command: "STATE" })
        const second = queue.send({ command: "STATE" })
        queue.receive('{"a"')
        queue.receive(':1}\n{"early":true}\n')
        queue.receive('{"a":')
        queue.receive("2}\n")
        expect(await first).toEqual({ a: 1 })
        expect(await second).toEqual({ early: true })
    })

    it("wait on when Windows says something in between", async () => {
        const answer = queue.send({ command: "STATE" })
        queue.receive("\nA message of Windows\n")
        expect(queue.isIdle).toBe(false)
        queue.receive('{"a":1}\n')
        expect(await answer).toEqual({ a: 1 })
    })

    it("go on after a broken answer", async () => {
        const first = queue.send({ command: "NEXT" })
        const second = queue.send({ command: "STATE" })
        queue.receive('{"position":\n')
        queue.receive('{"position":2}\n')
        expect(await first).toEqual({ error: "broken" })
        expect(await second).toEqual({ position: 2 })
    })

    it("let a press go before a file that waits to be read", () => {
        queue.send({ command: "STATE" })
        queue.send({ command: "READ", path: "a" })
        queue.send({ command: "READ", path: "b" })
        queue.send({ command: "NEXT" })
        queue.send({ command: "PREV" })
        queue.send({ command: "SLIDE" })
        queue.send({ command: "NEXT" })
        for (let i = 0; i < 7; i++) queue.receive("{}\n")
        expect(sent()).toEqual(["STATE", "NEXT", "PREV", "NEXT", "READ", "READ", "SLIDE"])
        expect(written.slice(4, 6).map((a) => a.path)).toEqual(["a", "b"])
    })

    it("are dropped with their show, but a file is still read", async () => {
        const running = queue.send({ command: "NEXT" })
        const waiting = queue.send({ command: "NEXT" })
        queue.send({ command: "READ" })
        const slide = queue.send({ command: "SLIDE" })
        queue.dropSteps()
        expect(await slide).toEqual({ error: "dropped" })
        queue.send({ command: "STOP" })
        expect(await waiting).toEqual({ error: "dropped" })

        queue.receive('{"position":2}\n{"running":false}\n')
        expect(await running).toEqual({ position: 2 })
        expect(sent()).toEqual(["NEXT", "STOP", "READ"])
    })

    it("give up when no answer comes, and a late one goes to nobody", async () => {
        const first = queue.send({ command: "NEXT" }, 1000)
        const second = queue.send({ command: "NEXT" }, 1000)
        vi.advanceTimersByTime(1000)
        expect(gaveUp).toBe(1)
        queue.receive('{"position":2}\n')
        expect([await first, await second, await queue.send({ command: "STATE" })]).toEqual([{ error: "closed" }, { error: "closed" }, { error: "closed" }])
        expect(sent()).toEqual(["NEXT"])
    })
})
