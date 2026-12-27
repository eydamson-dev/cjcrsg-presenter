import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WorkQueue } from "./workQueue"

describe("WorkQueue", () => {
    let started: string[] = []
    const add = (queue: WorkQueue, id: string, first = false) => queue.add(id, () => started.push(id), first)

    beforeEach(() => {
        started = []
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it("never does more at once than the limit, with many added", () => {
        const queue = new WorkQueue(2, 1000)
        for (let i = 0; i < 50; i++) add(queue, String(i))
        expect(started).toEqual(["0", "1"])

        queue.finish("0", true)
        expect(started).toEqual(["0", "1", "2"])
    })

    it("tells if it worked, and does the same thing only once", async () => {
        const queue = new WorkQueue(2, 1000)
        const results = [add(queue, "a"), add(queue, "a"), add(queue, "b")]
        expect(started).toEqual(["a", "b"])

        queue.finish("a", true)
        queue.finish("b", false)
        expect(await Promise.all(results)).toEqual([true, true, false])
    })

    it("takes what the user looks at before the rest", () => {
        const queue = new WorkQueue(1, 1000)
        for (const id of ["a", "b", "c"]) add(queue, id)
        add(queue, "seen", true)
        add(queue, "c", true)

        for (const id of ["a", "c", "seen"]) queue.finish(id, true)
        expect(started).toEqual(["a", "c", "seen", "b"])
    })

    it("goes on when something never finishes or can't start", async () => {
        const queue = new WorkQueue(1, 1000)
        const stuck = add(queue, "stuck")
        vi.spyOn(console, "error").mockImplementationOnce(() => {})
        const broken = queue.add("broken", () => {
            throw new Error("broken")
        })
        add(queue, "next")

        vi.advanceTimersByTime(1000)
        expect(await stuck).toBe(false)
        expect(await broken).toBe(false)
        expect(started).toEqual(["stuck", "next"])

        // a late answer is ignored
        queue.finish("stuck", true)
        expect(started).toEqual(["stuck", "next"])
    })

    it("can do the same thing again later", () => {
        const queue = new WorkQueue(1, 1000)
        add(queue, "a")
        queue.finish("a", false)
        add(queue, "a")
        expect(started).toEqual(["a", "a"])
    })
})
