// A pretend AI for tests, in the form of OpenAI, with fixed answers. It never leaves this computer.
//
//   node config/testing/pretendAi.mjs 43117
//   In the app: "Another AI", address http://127.0.0.1:43117/v1, any key, model "pretend".
//
// The key "wrong-key" is refused (401). The answer depends on the last question, in any letter case,
// and comes after half a second. The first line that fits counts:
//
//   the test of "Test and save"      {"ok": true}
//   "sermon notes"                   Luke 15:20, Luke 19:10, 1 John 4:19, Romans 5:8 (the four of the notes)
//   "songs"                          Ephesians 2:8-9, Hebrews 10:22
//   "climbed a tree"                 Zacchaeus, Luke 19:1-10
//   "most important"                 Luke 19:9-10, only when an earlier question has "tree"
//   "does not exist"                 Luke 19:1-10, and two places that are not in the Bible
//   "nothing at all"                 only a place that is not in the Bible
//   "slow"                           the answer comes after 6 seconds
//   "broken"                         text that is not JSON
//   "error"                          fails (500) the first time, then the answer of the tree
//   anything else                    Psalms 23:1

import { createServer } from "node:http"
import { pathToFileURL } from "node:url"

const place = (book, chapter, from, to, key, note, source = "", part = 0) => ({ book, chapter, from, to, key, note, source, part })

const zacchaeus = place("Luke", 19, 1, 10, 4, "The whole story")
const tree = { text: "That is Zacchaeus, in Jericho.", places: [zacchaeus] }

const FIXED = [
    ["sermon notes", { text: "I found 4 verses for these notes:", places: [place("Luke", 15, 20, 20, 20, "The father runs", "notes"), place("Luke", 19, 10, 10, 10, "To seek and to save", "notes"), place("1 John", 4, 19, 19, 19, "He loved us first", "words"), place("Romans", 5, 8, 8, 8, "Love for sinners", "idea", 3)] }],
    ["songs", { text: "These fit your songs:", places: [place("Ephesians", 2, 8, 9, 8, "Saved by grace"), place("Hebrews", 10, 22, 22, 22, "Full assurance")] }]
]

function answerTo(question, earlier, state) {
    if (question.includes('answer with the json {"ok": true}')) return { ok: true }
    const fixed = FIXED.find(([words]) => question.includes(words))
    if (fixed) return fixed[1]
    if (question.includes("climbed a tree")) return tree
    if (question.includes("most important") && earlier.some((text) => text.includes("tree"))) return { text: "Jesus says why he came:", places: [place("Luke", 19, 9, 10, 10, "To seek and to save")] }
    if (question.includes("does not exist")) return { text: "Here is what I found:", places: [zacchaeus, place("Luke", 77, 1, 1, 1, "Not there"), place("Hesitations", 3, 4, 4, 4, "Not there")] }
    if (question.includes("nothing at all")) return { text: "Here is one:", places: [place("Luke", 77, 1, 1, 1, "Not there")] }
    if (question.includes("slow")) return { ...tree, delay: 6000 }
    if (question.includes("broken")) return "This is not JSON {"
    if (question.includes("error")) return state.failed++ ? tree : null
    return { text: "Here is one:", places: [place("Psalms", 23, 1, 1, 1, "The Lord is my shepherd")] }
}

function send(response, status, data) {
    response.writeHead(status, { "content-type": "application/json" })
    response.end(JSON.stringify(data))
}

export function startPretendAi(port = 0) {
    const state = { failed: 0 }

    const server = createServer((request, response) => {
        let body = ""
        request.setEncoding("utf8")
        request.on("data", (chunk) => (body += chunk))
        request.on("end", () => {
            if (request.headers.authorization === "Bearer wrong-key") return send(response, 401, { error: { message: "Invalid API key" } })
            if (request.method === "GET" && request.url === "/v1/models") return send(response, 200, { object: "list", data: [{ id: "pretend", object: "model" }] })
            if (request.method !== "POST" || request.url !== "/v1/chat/completions") return send(response, 404, { error: { message: "Not found" } })

            let messages
            try {
                messages = JSON.parse(body)
                    .messages.filter((m) => m.role === "user")
                    .map((m) => String(m.content).toLowerCase())
            } catch {
                return send(response, 400, { error: { message: "Bad request" } })
            }

            const answer = answerTo(messages.at(-1) || "", messages.slice(0, -1), state)
            const { delay = 500, ...data } = typeof answer === "object" && answer ? answer : {}

            setTimeout(() => {
                if (answer === null) return send(response, 500, { error: { message: "Server error" } })
                const content = typeof answer === "string" ? answer : JSON.stringify(data)
                send(response, 200, { object: "chat.completion", model: "pretend", choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] })
            }, delay)
        })
    })

    return new Promise((resolve, reject) => {
        server.once("error", reject)
        server.listen(port, "127.0.0.1", () => resolve(server))
    })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const server = await startPretendAi(Number(process.argv[2] || 43117))
    console.log(`Pretend AI on http://127.0.0.1:${server.address().port}/v1`)
}
