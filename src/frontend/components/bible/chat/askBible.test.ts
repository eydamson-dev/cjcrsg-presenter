import { get, writable } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ request: vi.fn(), send: vi.fn() }))
vi.mock("../../../stores", () => ({ ai: writable({}), saved: writable(true) }))
vi.mock("../../../IPC/main", () => ({ requestMain: mocks.request, sendMain: mocks.send }))

import { ai, saved } from "../../../stores"
import { ANSWER_SCHEMA, askBible, getSystemPrompt, readAnswer } from "./askBible"

const luke = { book: "Luke", chapter: 19, from: 1, to: 10, key: 4, note: "The whole story", source: "", part: 0 }
const answer = { text: "That is Zacchaeus.", places: [luke] }
const readPlaces = (...places: any[]) => readAnswer(JSON.stringify({ text: "Here", places }))?.places

describe("reading the answer", () => {
    it("takes JSON, also with a code block or other text around it", () => {
        const json = JSON.stringify(answer, null, 2)
        const texts = [json, "```json\n" + json + "\n```", `Here you are {smile}: ${json} I hope "it" helps }`, `I think {"about": 1}.\n${json}`]
        for (const text of texts) expect(readAnswer(text)).toEqual(answer)
        expect(readAnswer(JSON.stringify([luke]))?.places).toEqual([luke])
        expect(readAnswer('So: {"text": "A } and a \\" in it", "places": []}')?.text).toBe('A } and a " in it')
    })

    it("is nothing when it can not be read", () => {
        for (const text of ["", "This is not JSON {", "null", "5", '{"ok": true}', '{"text": "", "places": []}', '{"text": "Cut off", "places": [{"book"']) expect(readAnswer(text)).toBeNull()
    })

    it("takes numbers as text, and fills in what is missing", () => {
        expect(readPlaces({ ...luke, chapter: "19", from: "1", to: "10", key: "4" })).toEqual([luke])
        expect(readPlaces({ book: "John", chapter: 3, from: 16 })).toEqual([{ book: "John", chapter: 3, from: 16, to: 16, key: 16, note: "", source: "", part: 0 }])
        expect(readPlaces({ ...luke, from: 10, to: 1, key: 99 })).toMatchObject([{ from: 1, to: 10, key: 1 }])
        expect(readPlaces({ book: "Psalms", chapter: "chapter 23" })).toMatchObject([{ book: "Psalms", chapter: 23, from: 1, to: 176 }])
    })

    it("takes a whole place in one field", () => {
        const place = { book: "Luke", chapter: 19, from: 1, to: 10 }
        expect(readPlaces({ book: "Luke", chapter: "19:1-10" }, { book: "Luke 19:1-10" }, { book: "Luke 19:1-10", chapter: 19, from: 1, to: 10 }, { book: "Luke", chapter: 19, from: "1-10" })).toMatchObject([place, place, place, place])
        expect(readPlaces({ book: "1 John", chapter: "4:19" })).toMatchObject([{ book: "1 John", chapter: 4, from: 19, to: 19 }])
    })

    it("leaves out what is not a place, and what is too much", () => {
        expect(readPlaces(null, "Luke 19", { chapter: 3 }, { book: "Luke" }, { book: {}, chapter: 1 }, luke)).toEqual([luke])
        const many = JSON.stringify({ text: "Here", places: Array.from({ length: 30 }, () => luke) })
        expect(readAnswer(many)?.places).toHaveLength(6)
        expect(readAnswer(many, "notes")?.places).toHaveLength(20)
    })

    it("only has a source for notes", () => {
        const idea = JSON.stringify({
            text: "",
            places: [
                { ...luke, source: "idea", part: "3" },
                { ...luke, source: "words", part: 2 },
                { ...luke, source: "none" }
            ]
        })
        expect(readAnswer(idea, "notes")?.places.map((a) => [a.source, a.part])).toEqual([["idea", 3], ["words", 0], ["", 0]]) // prettier-ignore
        expect(readAnswer(idea)?.places.map((a) => [a.source, a.part])).toEqual([["", 0], ["", 0], ["", 0]]) // prettier-ignore
    })
})

describe("asking", () => {
    const messages = [{ role: "user" as const, content: "the short man" }]
    const ask = (kind?: "notes" | "songs") => askBible(messages, { sessionId: "s1", bibleName: "KJV", kind })

    beforeEach(() => {
        mocks.request.mockReset().mockResolvedValue({ text: JSON.stringify(answer) })
        ai.set({ llm: { provider: "opencode", model: "deepseek-v4.1-flash", plan: "go" } })
    })

    it("sends the messages with the connection that is there", async () => {
        expect(await ask()).toEqual(answer)
        const [channel, data, , timeout] = mocks.request.mock.calls[0]
        expect(channel).toBe("AI_LLM_COMPLETE")
        expect(data).toMatchObject({ providerId: "opencode", model: "deepseek-v4.1-flash", plan: "go", options: { messages, sessionId: "s1", jsonSchema: ANSWER_SCHEMA } })
        expect(data.options.systemPrompt).toContain("KJV")
        expect(timeout).toBeGreaterThan(60000)
        expect(get(ai).enabled).toBeUndefined()
    })

    it("sends the plan of the model and how much to think", async () => {
        const llm = { provider: "opencode", model: "a", plan: "go" as const }
        const cases: [any, any][] = [
            [{}, { plan: "go", effort: undefined }],
            [
                { effort: { fast: "low", long: "high" }, modelPlan: "zen" },
                { plan: "zen", effort: "low" }
            ],
            [
                { effort: { fast: "low", long: "high" }, thinkLonger: true },
                { plan: "go", effort: "high" }
            ],
            [
                { effort: { fast: "max" }, thinkLonger: true },
                { plan: "go", effort: "max" }
            ]
        ]
        for (const [extra, sent] of cases) {
            ai.set({ llm: { ...llm, ...extra } })
            await ask()
            expect(mocks.request.mock.lastCall?.[1]).toMatchObject(sent)
        }
        expect(Object.keys(get(ai).llm?.times || {})).toEqual(["opencode/a/fast"])
    })

    it("keeps how long an answer took, but not for notes or without an answer", async () => {
        // as the real one does when the settings change
        const stop = ai.subscribe(() => saved.set(false))
        saved.set(true)
        mocks.send.mockClear()
        ai.update((a) => ({ ...a, llm: { ...a.llm, effort: { fast: "low", long: "high" }, thinkLonger: true } }))
        saved.set(true)

        await ask("notes")
        mocks.request.mockResolvedValueOnce({ text: "", code: "limit" })
        await expect(ask()).rejects.toMatchObject({ reason: "limit" })
        expect(get(ai).llm?.times).toBeUndefined()
        expect(mocks.send).not.toHaveBeenCalled()

        await ask()
        await ask("songs")
        expect(get(ai).llm?.times?.["opencode/deepseek-v4.1-flash/long"]).toHaveLength(2)
        expect(mocks.send).toHaveBeenLastCalledWith("SET_STORE_VALUE", { file: "SETTINGS", key: "ai", value: get(ai) })
        expect(get(saved)).toBe(true)
        stop()
    })

    it("tells why there is no answer", async () => {
        const cases: [any, string][] = [[undefined, "time"], [{ text: "", error: "Refused", code: "key" }, "key"], [{ text: "", error: "?" }, "other"], [{ text: "This is not JSON {" }, "other"]] // prettier-ignore
        for (const [response, reason] of cases) {
            mocks.request.mockResolvedValue(response)
            await expect(ask()).rejects.toMatchObject({ reason })
        }

        mocks.request.mockClear()
        ai.set({})
        await expect(ask()).rejects.toMatchObject({ reason: "key" })
        expect(mocks.request).not.toHaveBeenCalled()
    })

    it("has other rules for notes and songs", () => {
        expect(getSystemPrompt("KJV", "notes")).toContain("at most 20 places")
        expect(getSystemPrompt("KJV", "songs")).toContain("songs")
        expect(getSystemPrompt("")).not.toContain("The Bible that is open")
    })

    // some AIs refuse a form where a field is optional
    it("has a form with all fields required", () => {
        const item = ANSWER_SCHEMA.properties.places.items
        expect(item.required).toEqual(Object.keys(item.properties))
        expect(ANSWER_SCHEMA.required).toEqual(Object.keys(ANSWER_SCHEMA.properties))
        expect([item.additionalProperties, ANSWER_SCHEMA.additionalProperties]).toEqual([false, false])
    })
})
