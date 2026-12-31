// A stand-in for PowerPoint, with 8 made-up slides, to look at the screens without Windows. It answers the same commands as
// public/assets/bin/powerpoint-connector.js, but opens no window: there is no picture of a running show to see.
//
//   CJCRSG_POWERPOINT=stand-in node .claude/skills/start-build/app.mjs start
//
// Any file that exists will do, also an empty one. Slide 3 has two effects, and slide 5 has no notes.
// Words in the name of the file change it, and more than one can be used:
//
//   "hidden"    slides 4 and 8 are hidden
//   "many"      100 slides
//   "4x3"       slides of 4:3
//   "long"      a very long note on slide 2
//   "slow"      each answer takes 3 seconds
//   "ends10"    the show is closed in PowerPoint, 10 seconds after the start. Any number will do.
//   "broken"    it cannot be opened

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { createInterface } from "node:readline"

const SLIDES = [
    ["Walking by faith", ["Sunday message"], "title", "Welcome everyone. Wait until all are seated.\n\nStart with a short prayer."],
    ["Where are you waiting?", [], "title", "Give them a moment to think."],
    ["What faith looks like", ["Trust before you see", "One step at a time", "Together, not alone"], "list", "Ask: who here is waiting for something? Give them time.\n\nThen tell the story of the farmer who planted before the rain came.\n\nDo not read the three points out loud. Let them appear one by one."],
    ["The farmer and the rain", ["He planted before the clouds came"], "picture", "Tell it slowly."],
    ["Three small steps", ["Pray", "Ask", "Go"], "list", ""],
    ["When it feels slow", ["Keep planting"], "picture", "Read Galatians 6:9 <together> & wait."],
    ["This week", ["Call one person", "Join a prayer group"], "list", "The sign-up list is at the door."],
    ["Let us pray", [], "title", "Invite the singers to come up."]
]
const EFFECTS = { 3: 2 }

const has = (path, word) => basename(path).toLowerCase().includes(word)
const count = (path) => (has(path, "many") ? 100 : SLIDES.length)
const isHidden = (path, number) => has(path, "hidden") && [4, 8].includes(number)
const slideAt = (number) => SLIDES[(number - 1) % SLIDES.length]
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const problem = (code) => Object.assign(new Error(`The stand-in says: ${code}`), { code })

const BACKGROUNDS = {
    title: '<linearGradient id="g" x2="1" y2="1"><stop stop-color="#0f4c5c"/><stop offset=".6" stop-color="#1b7f79"/><stop offset="1" stop-color="#e09f3e"/></linearGradient><rect width="100%" height="100%" fill="url(#g)"/>',
    list: '<rect width="100%" height="100%" fill="#fdf6e3"/><rect x="78%" width="22%" height="100%" fill="#e09f3e"/>',
    picture: '<rect width="100%" height="100%" fill="#f3b562"/><rect y="45%" width="100%" height="55%" fill="#7a9e4b"/><rect y="60%" width="100%" height="40%" fill="#4e6e30"/>'
}

function draw(number, width, height) {
    const [title, lines, kind] = slideAt(number)
    const isList = kind === "list"
    const place = isList ? 'x="58"' : 'x="50%" text-anchor="middle"'
    const top = isList ? 112 : height / 2 + (lines.length ? 0 : 20)
    const text = lines.map((line, i) => `<text ${place} y="${top + 60 + i * 60}" font-size="35">${isList ? "● " : ""}${line}</text>`).join("")
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${BACKGROUNDS[kind]}<g font-family="Montserrat, sans-serif" fill="${isList ? "#17323a" : "#fff"}"><text ${place} y="${top}" font-size="60" font-weight="700">${title}</text>${text}</g></svg>`
}

let show = null

function open(path) {
    if (!existsSync(path)) throw problem("no-file")
    if (has(path, "broken")) throw problem("cannot-open")
}

function state() {
    if (show?.endsAt < Date.now()) show = null
    if (!show) return { running: false }

    const clicks = EFFECTS[show.position] || 0
    const { path, position, click } = show
    return { running: true, name: basename(path), state: 1, slides: count(path), position, click, clicks, atEnd: !visible(position, 1) && click >= clicks }
}

/** the next slide in this direction that is not hidden */
function visible(from, step) {
    for (let i = from + step; i >= 1 && i <= count(show.path); i += step) if (!isHidden(show.path, i)) return i
    return 0
}

function move(action) {
    if (!state().running) throw problem("not-running")
    action()
    return state()
}

const goTo = (position, click = 0) => Object.assign(show, { position, click })

const COMMANDS = {
    CHECK: () => ({ installed: true }),
    READ({ path, folder, from = 1 }) {
        open(path)
        mkdirSync(folder, { recursive: true })
        const width = 960
        const height = has(path, "4x3") ? 720 : 540

        // in parts of 3, as the real one answers after a while
        const length = Math.min(3, count(path) - from + 1)
        const slides = Array.from({ length }, (_, i) => {
            const number = from + i
            const [title, , , notes] = slideAt(number)
            const image = join(folder, `${number}.svg`)
            writeFileSync(image, draw(number, width, height))
            const isLong = number === 2 && has(path, "long")
            return { image, title, notes: isLong ? Array(60).fill(SLIDES[2][3]).join("\n\n") : notes, hidden: isHidden(path, number) }
        })
        return { slides, width, height, more: from + length <= count(path) }
    },
    START({ path }) {
        show = null
        open(path)
        show = { path, position: 1, click: 0, endsAt: Date.now() + Number(/ends(\d+)/.exec(basename(path))?.[1] || Infinity) * 1000 }
        return state()
    },
    NEXT: () =>
        move(() => {
            const { click, clicks, atEnd } = state()
            if (atEnd) return
            if (click < clicks) show.click++
            else goTo(visible(show.position, 1))
        }),
    PREV: () =>
        move(() => {
            const before = visible(show.position, -1)
            if (show.click) show.click--
            else if (before) goTo(before, EFFECTS[before] || 0)
        }),
    GOTO: ({ slide, click = 0 }) =>
        move(() => {
            if (!(slide >= 1 && slide <= count(show.path))) throw problem("failed")
            goTo(slide, click)
        }),
    FIRST: () => move(() => goTo(1)),
    STATE: state,
    STOP() {
        show = null
        return state()
    }
}

for await (const line of createInterface({ input: process.stdin })) {
    if (!line) continue

    let answer
    try {
        const data = JSON.parse(line)
        if (!Object.hasOwn(COMMANDS, data.command)) throw problem("bad-command")
        if (has(data.path || show?.path || "", "slow")) await wait(3000)
        answer = COMMANDS[data.command](data)
    } catch (error) {
        answer = { error: error.code || "failed", message: error.message }
    }
    process.stdout.write(`${JSON.stringify(answer)}\n`)
}
