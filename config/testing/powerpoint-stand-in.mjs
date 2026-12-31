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
//
// The text in the file changes slides, one to a line, also while it plays:
//
//   2: Any words    the title of slide 2
//   -3              slide 3 is gone
//   half            it is not written completely, so it cannot be opened
//
// A second file with ".open" after its name is the user who has it open in PowerPoint. What is in that one shows at once.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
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
const isOpen = (path) => existsSync(`${path}.open`)
const textOf = (path) => readFileSync(isOpen(path) ? `${path}.open` : path, "utf8")

/** the slides with the changes of this text: { number, title } */
function slidesOf(path, text) {
    const lines = text.split("\n")
    return Array.from({ length: has(path, "many") ? 100 : SLIDES.length }, (_, i) => i + 1)
        .filter((number) => !lines.includes(`-${number}`))
        .map((number) => ({ number, title: lines.find((a) => a.startsWith(`${number}: `))?.slice(`${number}: `.length) ?? slideAt(number)[0] }))
}
const isHidden = (path, number) => has(path, "hidden") && [4, 8].includes(number)
const slideAt = (number) => SLIDES[(number - 1) % SLIDES.length]
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const problem = (code) => Object.assign(new Error(`The stand-in says: ${code}`), { code })

const BACKGROUNDS = {
    title: '<linearGradient id="g" x2="1" y2="1"><stop stop-color="#0f4c5c"/><stop offset=".6" stop-color="#1b7f79"/><stop offset="1" stop-color="#e09f3e"/></linearGradient><rect width="100%" height="100%" fill="url(#g)"/>',
    list: '<rect width="100%" height="100%" fill="#fdf6e3"/><rect x="78%" width="22%" height="100%" fill="#e09f3e"/>',
    picture: '<rect width="100%" height="100%" fill="#f3b562"/><rect y="45%" width="100%" height="55%" fill="#7a9e4b"/><rect y="60%" width="100%" height="40%" fill="#4e6e30"/>'
}

function draw({ number, title }, width, height) {
    const [, lines, kind] = slideAt(number)
    const isList = kind === "list"
    const place = isList ? 'x="58"' : 'x="50%" text-anchor="middle"'
    const top = isList ? 112 : height / 2 + (lines.length ? 0 : 20)
    const text = lines.map((line, i) => `<text ${place} y="${top + 60 + i * 60}" font-size="35">${isList ? "● " : ""}${line}</text>`).join("")
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${BACKGROUNDS[kind]}<g font-family="Montserrat, sans-serif" fill="${isList ? "#17323a" : "#fff"}"><text ${place} y="${top}" font-size="60" font-weight="700">${title}</text>${text}</g></svg>`
}

let show = null

function open(path) {
    if (!existsSync(path)) throw problem("no-file")
    const text = textOf(path)
    if (has(path, "broken") || text.startsWith("half")) throw problem("cannot-open")
    return text
}

/** those of the show: from the user's own window as they are now, or as they were when it started */
const playing = () => slidesOf(show.path, show.isTheirs ? textOf(show.path) : show.text)
const indexOf = (slides, number) => slides.findIndex((a) => a.number === number)

function state() {
    if (show?.endsAt < Date.now()) show = null
    if (show?.isTheirs && !isOpen(show.path)) return { running: false, closedFile: true }
    if (!show) return { running: false, closedFile: false }

    const slides = playing()
    // PowerPoint goes to the one that took its place
    if (indexOf(slides, show.number) < 0) goTo((slides.find((a) => a.number > show.number) || slides.at(-1)).number)

    const { path, number, click, isTheirs, name } = show
    const clicks = EFFECTS[number] || 0
    const user = isTheirs ? { saved: false, edited: number } : { opened: isOpen(path) }
    return { running: true, name, state: 1, slides: slides.length, position: indexOf(slides, number) + 1, click, clicks, atEnd: !visible(number, 1) && click >= clicks, theirs: isTheirs, moving: false, typing: false, ...user }
}

/** the next slide in this direction that is not hidden */
function visible(from, step) {
    const slides = playing()
    for (let i = indexOf(slides, from) + step; slides[i]; i += step) if (!isHidden(show.path, slides[i].number)) return slides[i].number
    return 0
}

function move(action) {
    if (!state().running) throw problem("not-running")
    action()
    return state()
}

/** where the show is, in the new version */
function placeInNew(slides) {
    const { number, click } = show
    if (indexOf(slides, number) >= 0) return { number, click }
    return { number: slides.findLast((a) => a.number < number)?.number || slides[0].number, click: 0 }
}

function picture(path, slide, image) {
    const height = has(path, "4x3") ? 720 : 540
    writeFileSync(image, draw(slide, 960, height))
    const notes = slide.number === 2 && has(path, "long") ? Array(60).fill(SLIDES[2][3]).join("\n\n") : slideAt(slide.number)[3]
    return { image, id: slide.number, title: slide.title, notes, hidden: isHidden(path, slide.number) }
}

const goTo = (number, click = 0) => Object.assign(show, { number, click })

let copies = 0

const COMMANDS = {
    CHECK: () => ({ installed: true }),
    READ({ path, folder, from = 1 }) {
        const all = slidesOf(path, open(path))
        mkdirSync(folder, { recursive: true })

        // in parts of 3, as the real one answers after a while
        const part = all.slice(from - 1, from + 2)
        const slides = part.map((slide, i) => picture(path, slide, join(folder, `${from + i}.svg`)))
        return { slides, width: 960, height: has(path, "4x3") ? 720 : 540, more: from + part.length <= all.length, unsaved: isOpen(path) }
    },
    ORDER() {
        if (!state().running) throw problem("not-running")
        return { ids: playing().map((a) => a.number) }
    },
    SLIDE({ id, image }) {
        if (!state().running) throw problem("not-running")
        const slide = playing().find((a) => a.number === id)
        return slide ? { slide: picture(show.path, slide, image.replace(/png$/, "svg")) } : { gone: true }
    },
    START({ path, slide = 1, click = 0, renew }) {
        const text = renew && show ? open(path) : ((show = null), open(path))
        const slides = slidesOf(path, text)
        const place = show ? placeInNew(slides) : { number: slides[Math.min(slide, slides.length) - 1].number, click }
        const isTheirs = isOpen(path)
        // a copy has another name each time
        const name = show && !isTheirs ? `${++copies}-${basename(path)}` : basename(path)
        show = { path, text, isTheirs, name, ...place, endsAt: show?.endsAt ?? Date.now() + Number(/ends(\d+)/.exec(basename(path))?.[1] || Infinity) * 1000 }
        return state()
    },
    NEXT: () =>
        move(() => {
            const { click, clicks, atEnd } = state()
            if (atEnd) return
            if (click < clicks) show.click++
            else goTo(visible(show.number, 1))
        }),
    PREV: () =>
        move(() => {
            const before = visible(show.number, -1)
            if (show.click) show.click--
            else if (before) goTo(before, EFFECTS[before] || 0)
        }),
    GOTO: ({ slide, click = 0 }) =>
        move(() => {
            const found = playing()[slide - 1]
            if (!found) throw problem("failed")
            goTo(found.number, click)
        }),
    FIRST: () => move(() => goTo(playing()[0].number)),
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
