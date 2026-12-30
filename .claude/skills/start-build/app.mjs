#!/usr/bin/env node
// A hidden copy of the app with its own test data. Nothing shows on the desktop, and it cannot reach the graphics card.
//   node app.mjs start [--repo <folder>] [--empty]   build if the code changed, then start with fresh test data
//   node app.mjs run [file.js]                       go through steps (from the file, or from the input)
//   node app.mjs stop | status | build
// The steps are JavaScript with Playwright's `page`. See checker.md for the helpers.

import { execFileSync, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { seed } from "./app-data.mjs"

const ROOT = join(homedir(), ".cache", "cjcrsg-hidden-app")
const RUNNING = join(ROOT, "running.json")
const SIZE = { width: 1500, height: 900 }

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null)

function isAlive(pid) {
    try {
        process.kill(pid, 0)
        return /bwrap/.test(readFileSync(`/proc/${pid}/cmdline`, "utf8"))
    } catch {
        return false
    }
}

export function running() {
    const state = readJson(RUNNING)
    return state && isAlive(state.pid) ? state : null
}

/** The newest change in anything the build is made of. */
function lastChange(repo) {
    let last = 0
    const look = (path) => {
        const stat = statSync(path)
        if (!stat.isDirectory()) return (last = Math.max(last, stat.mtimeMs))
        for (const name of readdirSync(path)) if (!["build", "node_modules"].includes(name)) look(join(path, name))
    }
    for (const part of ["src", "public", "config/typescript", "package.json"]) look(join(repo, part))
    return last
}

function part(repo, name, command, args) {
    return new Promise((done, failed) => {
        const child = spawn(command, args, { cwd: repo, env: { ...process.env, NODE_ENV: "production", FORCE_COLOR: "0" } })
        let out = ""
        child.stdout.on("data", (data) => (out += data))
        child.stderr.on("data", (data) => (out += data))
        child.on("close", (code) => (code ? failed(new Error(`The build stopped (${name}):\n${out.slice(-2500)}`)) : done()))
    })
}

/**
 * Builds the app and copies the result to a folder of its own, so `public/index.html` in the repository stays as it was.
 * Without `full` nothing is minified: that takes the longest and changes nothing you can see.
 */
export async function build(repo, full = false) {
    // two builds of one folder overwrite each other's files, and the result is a blank page
    const lock = join(ROOT, `building-${createHash("sha1").update(repo).digest("hex").slice(0, 8)}`)
    mkdirSync(ROOT, { recursive: true })
    const isBuilding = () => existsSync(lock) && existsSync(`/proc/${readFileSync(lock, "utf8")}`)
    while (isBuilding()) await wait(500)
    writeFileSync(lock, String(process.pid))
    try {
        return await makeBuild(repo, full)
    } finally {
        rmSync(lock, { force: true })
    }
}

async function makeBuild(repo, full) {
    const stage = join(ROOT, (full ? "full-" : "app-") + createHash("sha1").update(repo).digest("hex").slice(0, 8))
    const stamp = join(stage, "stamp.json")
    const change = lastChange(repo)
    if (readJson(stamp)?.change === change) return stage

    const index = join(repo, "public/index.html")
    const original = readFileSync(index, "utf8")
    try {
        await part(repo, "prepare", "node", ["scripts/preBuild.js"])
        await Promise.all([part(repo, "window", "npx", ["--no-install", "vite", "build"]), part(repo, "servers", "node", ["scripts/vite/createServerFiles.js"]), part(repo, "electron", "npx", ["--no-install", "tsc", "--p", "config/typescript/tsconfig.electron.prod.json"])])
        if (full) await part(repo, "finish", "node", ["scripts/postBuild.js"])
        rmSync(stage, { recursive: true, force: true })
        mkdirSync(stage, { recursive: true })
        for (const name of ["build", "public", "package.json", "config"]) execFileSync("cp", ["-a", "--reflink=auto", join(repo, name), stage])
        execFileSync("ln", ["-s", join(repo, "node_modules"), join(stage, "node_modules")])
        if (!full) {
            const html = original.replace('<script type="module" src="/src/frontend/main.ts"></script>', '<script type="module" crossorigin src="./build/bundle.js"></script><link rel="stylesheet" href="./build/bundle.css">')
            writeFileSync(join(stage, "public/index.html"), html)
        }
    } finally {
        writeFileSync(index, original)
        for (const id of ["svelte", "electron", "server"]) rmSync(join(repo, `config/typescript/tsconfig.${id}.prod.json`), { force: true })
    }
    writeFileSync(stamp, JSON.stringify({ change: lastChange(repo) }))
    return stage
}

/** Everything can be read, only `folder` can be written. There is no graphics card and no desktop in there. */
function sandbox(folder, cwd, env) {
    const set = Object.entries({ HOME: join(folder, "home"), XDG_CONFIG_HOME: join(folder, "home/.config"), TMPDIR: join(folder, "tmp"), NODE_ENV: "production", ...env })
    return [...["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/run/user", "--tmpfs", "/tmp", "--bind", folder, folder], ...["--unshare-pid", "--die-with-parent", "--chdir", cwd], ...["DISPLAY", "WAYLAND_DISPLAY", "DBUS_SESSION_BUS_ADDRESS"].flatMap((name) => ["--unsetenv", name]), ...set.flatMap(([name, value]) => ["--setenv", name, value])]
}

const HIDDEN = ["--ozone-platform=headless", "--ozone-override-screen-size=1920,1080", "--screen-info={1920x1080}", "--disable-gpu"]

export async function start(repo, { empty = false } = {}) {
    await stop()
    const stage = await build(repo)
    const folder = join(ROOT, "copy")
    rmSync(folder, { recursive: true, force: true })
    for (const name of ["home/.config", "tmp", "profile", "data"]) mkdirSync(join(folder, name), { recursive: true })
    seed(folder, empty)

    const log = openSync(join(ROOT, "log.txt"), "w")
    const electron = join(repo, "node_modules/electron/dist/electron")
    const args = [...sandbox(folder, stage, {}), electron, ".", "--no-sandbox", `--user-data-dir=${join(folder, "profile")}`, ...HIDDEN, "--remote-debugging-port=0"]
    // the copy lives on after this command, and is stopped by its own pid
    const child = spawn(
        "bwrap",
        args.filter((arg) => arg !== "--die-with-parent"),
        { detached: true, stdio: ["ignore", log, log] }
    )
    child.unref()
    writeFileSync(RUNNING, JSON.stringify({ pid: child.pid, repo, stage, folder, ...SIZE }))

    const portFile = join(folder, "profile/DevToolsActivePort")
    for (let i = 0; i < 100; i++) {
        await wait(200)
        if (!isAlive(child.pid)) break
        if (!existsSync(portFile)) continue
        const port = Number(readFileSync(portFile, "utf8").split("\n")[0])
        writeFileSync(RUNNING, JSON.stringify({ pid: child.pid, port, repo, stage, folder, ...SIZE }))
        const pages = await connect().catch(() => null)
        if (!pages) continue
        await pages.browser.close()
        return running()
    }
    await stop()
    throw new Error(`The app did not start:\n${readFileSync(join(ROOT, "log.txt"), "utf8").slice(-2500)}`)
}

/** The sandbox is two processes. The inner one takes the whole app with it, the outer one alone would leave it running. */
export async function stop() {
    const state = running()
    if (!state) return false
    const inner = readFileSync(`/proc/${state.pid}/task/${state.pid}/children`, "utf8").trim().split(" ").filter(Boolean).map(Number)
    for (const pid of inner) process.kill(pid, "SIGKILL")
    const left = () => [...inner, state.pid].filter(isAlive)
    for (let i = 0; i < 25 && left().length; i++) await wait(200)
    for (const pid of left()) process.kill(pid, "SIGKILL")
    rmSync(RUNNING, { force: true })
    return true
}

/** Two windows load the same page: the one with `.top` is the app, the other is what the audience sees. */
async function connect() {
    const state = running()
    if (!state) throw new Error("The hidden app is not running: node app.mjs start")
    const { chromium } = createRequire(join(state.repo, "package.json"))("playwright")
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${state.port}`, { timeout: 10_000 })
    const found = { browser, state, page: null, output: null }
    for (let i = 0; i < 50 && !found.page; i++) {
        for (const page of browser.contexts().flatMap((context) => context.pages())) {
            if (!page.url().includes("index.html")) continue
            if (await page.evaluate(() => Boolean(document.querySelector(".top"))).catch(() => false)) found.page = page
            else found.output = page
        }
        if (!found.page) await wait(200)
    }
    if (!found.page) throw new Error("The app shows no main window")
    return found
}

/** What eyes miss and a machine sees: words of the code, text that is cut off or covered, broken pictures, buttons outside the window. */
const findMistakes = () => {
    const found = []
    const name = (el) => `<${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}>`
    const short = (text) => text.trim().replace(/\s+/g, " ").slice(0, 60)
    // also what lets the mouse through can lie over something
    const all = document.head.appendChild(document.createElement("style"))
    all.textContent = "* { pointer-events: auto !important; }"

    for (const el of document.body.querySelectorAll("*")) {
        const box = el.getBoundingClientRect()
        if (box.width < 4 || box.height < 4 || !el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) continue
        if (el.tagName === "IMG" && el.complete && !el.naturalWidth && el.getAttribute("src")) found.push(`broken picture: ${name(el)} in ${name(el.parentElement)}`)

        const node = [...el.childNodes].find((child) => child.nodeType === 3 && child.textContent.trim())
        const style = getComputedStyle(el)
        if (node && el.scrollWidth > el.clientWidth + 1 && style.overflowX !== "visible" && !["auto", "scroll"].includes(style.overflowX)) found.push(`cut off: "${short(el.textContent)}" ${name(el)} shows ${el.clientWidth} of ${el.scrollWidth} px`)
        if (/^(BUTTON|INPUT|A)$/.test(el.tagName) && (box.right > innerWidth + 1 || box.bottom > innerHeight + 1) && !el.closest(".drawer")) found.push(`outside the window: "${short(el.textContent || el.id)}" ${name(el)}`)
        for (const text of [node?.textContent, el.title, el.placeholder]) if (/\[[a-z_]+\.[a-z0-9_]+\]/i.test(text || "")) found.push(`a word of the code: "${short(text)}" ${name(el)}`)
        if (!node) continue

        // the part of the text that can be seen, without what is scrolled away
        const range = document.createRange()
        range.selectNodeContents(node)
        const rect = range.getBoundingClientRect()
        const seen = { left: Math.max(rect.left, 0), top: Math.max(rect.top, 0), right: Math.min(rect.right, innerWidth), bottom: Math.min(rect.bottom, innerHeight) }
        for (let parent = el; parent; parent = parent.parentElement) {
            if (getComputedStyle(parent).overflow === "visible") continue
            const clip = parent.getBoundingClientRect()
            Object.assign(seen, { left: Math.max(seen.left, clip.left), top: Math.max(seen.top, clip.top), right: Math.min(seen.right, clip.right), bottom: Math.min(seen.bottom, clip.bottom) })
        }
        if (seen.right - seen.left < 6 || seen.bottom - seen.top < 6) continue
        const over = [0.1, 0.5, 0.9].map((part) => document.elementFromPoint(seen.left + (seen.right - seen.left) * part, (seen.top + seen.bottom) / 2)).find((hit) => hit && !hit.contains(el) && !el.contains(hit))
        const size = over?.getBoundingClientRect()
        // a window or a menu lies over things on purpose
        if (over && size.width * size.height < (innerWidth * innerHeight) / 5 && !over.closest(".popup, .contextMenu, #contextMenu, [role=menu], [role=dialog]")) found.push(`covered: "${short(node.textContent)}" ${name(el)} by "${short(over.textContent).slice(0, 30)}" ${name(over)}`)
    }
    all.remove()
    return [...new Set(found)]
}

/** The words and controls that can be seen, to find a selector without reading the code. */
const readOutline = (selector) => {
    const lines = []
    const quote = (label, text) => (text?.trim() ? ` ${label}"${text.trim().replace(/\s+/g, " ").slice(0, 60)}"` : "")
    const look = (el) => {
        if (!el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) return
        const box = el.getBoundingClientRect()
        const control = /^(BUTTON|INPUT|TEXTAREA|SELECT|A)$/.test(el.tagName) || el.getAttribute("role") === "button" || el.isContentEditable
        const text = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())
        if ((control || text) && box.width > 3 && box.bottom > 0 && box.top < innerHeight) {
            const classes = typeof el.className === "string" ? el.className.replace(/\bs-\S+|svelte-\S+/g, "").trim().split(/\s+/).filter(Boolean).slice(0, 3) : [] // prettier-ignore
            lines.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${classes.map((name) => "." + name).join("")}${quote("", control ? el.innerText || el.value : el.textContent)}${quote("title=", el.title || el.dataset.title)}${quote("placeholder=", el.placeholder)}${el.disabled ? " disabled" : ""} ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`)
        }
        if (!control || el.isContentEditable) for (const child of el.children) look(child)
    }
    document.querySelectorAll(selector).forEach(look)
    return lines
}

/** What the audience sees: the words, and the names of the pictures and videos. */
const readScreen = () => {
    const media = [...document.querySelectorAll("img, video, iframe")].filter((el) => el.checkVisibility()).map((el) => decodeURIComponent((el.currentSrc || el.src || "").split(/[?#]/)[0]).split("/").pop()) // prettier-ignore
    return [document.body.innerText.trim().replace(/\s+/g, " ").slice(0, 200), ...new Set(media)].filter(Boolean).join(" + ") || "nothing"
}

export async function runSteps(code, out) {
    const { page, output, state } = await connect()
    const errors = []
    page.on("pageerror", (err) => errors.push(err.message))
    page.on("console", (message) => message.type() === "error" && !/Failed to load resource|ERR_|sentry-ipc/.test(message.text()) && errors.push(message.text()))
    page.setDefaultTimeout(8000)
    await page.setViewportSize({ width: state.width, height: state.height })
    mkdirSync(out, { recursive: true })

    const screen = async () => (output ? await output.evaluate(readScreen).catch(() => "no window") : "no window")
    const screenBefore = await screen()
    /** Each mistake is told once, until the app starts again. */
    const tellMistakes = async () => {
        const found = await page.evaluate(findMistakes)
        const fresh = found.filter((text) => !(state.told || []).includes(text))
        state.told = [...(state.told || []), ...fresh]
        writeFileSync(RUNNING, JSON.stringify(state))
        fresh.slice(0, 12).forEach((text) => console.log(`  ${text}`))
        if (fresh.length > 12) console.log(`  and ${fresh.length - 12} more`)
    }

    const helpers = {
        page,
        output,
        wait,
        log: (...args) => console.log(...args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg)))),
        size: async (width, height) => {
            Object.assign(state, { width, height })
            writeFileSync(RUNNING, JSON.stringify(state))
            await page.setViewportSize({ width, height })
            await wait(300)
        },
        shot: async (name, target = page) => {
            const path = join(out, name.replace(/(\.png)?$/, ".png"))
            await (typeof target === "string" ? page.locator(target).first() : target).screenshot({ path })
            console.log(`picture: ${path}`)
            await tellMistakes()
        },
        outline: async (selector = "body") => {
            const lines = await page.evaluate(readOutline, selector)
            console.log(lines.length ? lines.slice(0, 150).join("\n") : `nothing to see in ${selector}`)
            if (lines.length > 150) console.log(`and ${lines.length - 150} more: take a smaller part`)
        }
    }
    const AsyncFunction = (async () => {}).constructor
    try {
        await new AsyncFunction(...Object.keys(helpers), code)(...Object.values(helpers))
    } catch (err) {
        const line = /<anonymous>:(\d+)/.exec(err.stack || "")
        console.log(`STOPPED${line ? ` at line ${line[1] - 2}` : ""}: ${err.message.split("\n").slice(0, 12).join("\n")}`)
        await helpers.shot("stopped").catch(() => {})
        process.exitCode = 1
    }
    const screenAfter = await screen()
    console.log(screenAfter === screenBefore ? "The audience's screen is the same as before." : `The audience's screen changed\n  from: ${screenBefore}\n  to: ${screenAfter}`)
    if (errors.length) console.log(`errors in the app:\n${[...new Set(errors)].slice(0, 8).join("\n").slice(0, 2000)}`)
}

/** The real build, and the app test in it, in the same kind of sandbox. */
export const withoutNoise = (text) =>
    text
        .replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")
        .split("\n")
        .filter((line) => line.trim() && !/^npm notice|sentry-ipc|^\s+at .*(bundle\.js|<anonymous>)/.test(line))
        .join("\n")

export async function appTest(repo) {
    const folder = join(ROOT, "test")
    rmSync(folder, { recursive: true, force: true })
    for (const name of ["home/.config", "tmp", "config"]) mkdirSync(join(folder, name), { recursive: true })
    let stage
    try {
        stage = await build(repo, true)
    } catch (err) {
        return { failed: err.message }
    }
    // the test runs in a writable copy: it leaves pictures and results next to itself
    const app = join(folder, "app")
    execFileSync("cp", ["-a", "--reflink=auto", stage, app])
    // a change in the test alone makes no new build, so the test comes from the repository
    execFileSync("cp", ["-a", "--reflink=auto", join(repo, "config"), app])
    const env = { APP_TEST_ARGS: HIDDEN.join(" "), APP_TEST_TIMEOUT: "8000", ELECTRON_DISABLE_SANDBOX: "1", PLAYWRIGHT_BROWSERS_PATH: join(homedir(), ".cache/ms-playwright") }
    const args = [...sandbox(folder, app, env), "npx", "--no-install", "playwright", "test", "--config", "config/testing/playwright.config.ts"]
    return new Promise((done) => {
        const child = spawn("bwrap", args, { timeout: 180_000, killSignal: "SIGKILL" })
        let text = ""
        child.stdout.on("data", (data) => (text += data))
        child.stderr.on("data", (data) => (text += data))
        child.on("close", (code) => {
            if (!code) rmSync(folder, { recursive: true, force: true })
            done({ failed: code ? withoutNoise(text).slice(-3000) : "" })
        })
    })
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
    const [, , command, ...rest] = process.argv
    const value = (name, other) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : other)
    const repo = resolve(value("--repo", join(fileURLToPath(import.meta.url), "../../../..")))
    try {
        if (command === "start") {
            const state = await start(repo, { empty: rest.includes("--empty") })
            console.log(`The hidden app runs (pid ${state.pid}), ${SIZE.width}x${SIZE.height}, with ${rest.includes("--empty") ? "no" : "test"} data.`)
        } else if (command === "run") {
            const file = rest[0] && !rest[0].startsWith("--") ? rest[0] : "/dev/stdin"
            await runSteps(readFileSync(file, "utf8"), resolve(value("--out", process.env.APP_PICTURES || join(ROOT, "pictures"))))
        } else if (command === "build") console.log(await build(repo))
        else if (command === "stop") console.log((await stop()) ? "Stopped." : "It was not running.")
        else if (command === "status") console.log(running() ? JSON.stringify(running()) : "Not running.")
        else {
            console.log(
                readFileSync(fileURLToPath(import.meta.url), "utf8")
                    .split("\n")
                    .slice(1, 7)
                    .join("\n")
            )
            process.exit(2)
        }
    } catch (err) {
        console.error(err.message)
        process.exit(1)
    }
    process.exit()
}
