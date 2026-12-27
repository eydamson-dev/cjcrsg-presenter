type Work = { id: string; start: () => void; resolve: (success: boolean) => void }

/**
 * Does a few things at a time, and the rest when there is room.
 * The work is started here, but it is done somewhere else: "finish" has to be called for it.
 */
export class WorkQueue {
    private waiting: Work[] = []
    private running = new Map<string, { work: Work; timeout: NodeJS.Timeout }>()
    private promises = new Map<string, Promise<boolean>>()

    constructor(
        private maxRunning: number,
        /** Something that never finishes must not block the others. */
        private maxTime: number
    ) {}

    /** The same id is only done once at a time. "first" is for what the user is looking at now. */
    add(id: string, start: () => void, first = false): Promise<boolean> {
        const existing = this.promises.get(id)
        if (existing) {
            if (first) this.moveFirst(id)
            return existing
        }

        const promise = new Promise<boolean>((resolve) => {
            const work = { id, start, resolve }
            if (first) this.waiting.unshift(work)
            else this.waiting.push(work)
        })
        this.promises.set(id, promise)

        this.next()
        return promise
    }

    finish(id: string, success: boolean) {
        const current = this.running.get(id)
        if (!current) return

        clearTimeout(current.timeout)
        this.running.delete(id)
        this.promises.delete(id)
        current.work.resolve(success)

        this.next()
    }

    private moveFirst(id: string) {
        const index = this.waiting.findIndex((a) => a.id === id)
        if (index > 0) this.waiting.unshift(...this.waiting.splice(index, 1))
    }

    private next() {
        while (this.running.size < this.maxRunning && this.waiting.length) {
            const work = this.waiting.shift()!
            const timeout = setTimeout(() => this.finish(work.id, false), this.maxTime)
            this.running.set(work.id, { work, timeout })

            try {
                work.start()
            } catch (err) {
                console.error(err)
                this.finish(work.id, false)
            }
        }
    }
}
