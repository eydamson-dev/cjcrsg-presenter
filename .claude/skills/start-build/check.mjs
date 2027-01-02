#!/usr/bin/env node
// Runs all checks at the same time and prints only what is new compared with the commit the work started from.
//   node check.mjs [--repo <folder>] [--base <commit>] [--app]
// --app also makes the real build and goes through the app test. Ends with 1 if something is new.

import { execFileSync, spawn } from "node:child_process"
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const CACHE = join(homedir(), ".cache", "cjcrsg-checks")
const FORMAT = 5 // change it when the stored results look different
const VITEST = ["vitest", "run", "--config", "config/testing/vitest.config.ts"]

/** What is there more often than before. The same mistake on another line is not new. */
export function newProblems(before, now) {
    const left = new Map()
    before.forEach((text) => left.set(text, (left.get(text) || 0) + 1))
    return now.filter((text) => {
        const count = left.get(text) || 0
        left.set(text, count - 1)
        return count <= 0
    })
}

export function readVitest(output, repo) {
    const result = JSON.parse(output.slice(output.indexOf('{"numTotal')))
    return result.testResults.flatMap((file) => {
        const path = file.name.replace(repo + "/", "")
        const failed = file.assertionResults.filter((test) => test.status === "failed")
        if (file.status === "failed" && !failed.length) return [{ path, key: `${path}: does not run`, text: `${path}: does not run\n${short(file.message)}` }]
        return failed.map((test) => ({ path, key: `${path}: ${test.fullName}`, text: `${path}: ${test.fullName}\n${short(test.failureMessages?.join("\n"))}` }))
    })
}

export const readSvelteCheck = (output) =>
    output
        .split("\n")
        .map((line) => /^\d+ ERROR "([^"]+)" (\d+):\d+ "(.*)"$/.exec(line))
        .filter(Boolean)
        // only the first line counts: the checker gives the details to the file that it happens to read first
        .map(([, path, line, message]) => ({ key: `${path}: ${message.split("\\n")[0]}`, text: `${path}:${line} ${short(message.replace(/\\n\s*/g, " "), 300)}` }))

export const readTypes = (output) =>
    output
        .split("\n")
        .filter((line) => !/\.test\.ts\(/.test(line)) // like scripts/checkLibraryTypes.js: the tests have their own way to load things
        .map((line) => /^(\S+)\((\d+),\d+\): (error TS.*)$/.exec(line))
        .filter(Boolean)
        .map(([, path, line, message]) => ({ key: `${path}: ${message}`, text: `${path}:${line} ${message}` }))

export const readEslint = (output, repo) =>
    JSON.parse(output).flatMap((file) =>
        file.messages.map((m) => {
            const path = file.filePath.replace(repo + "/", "")
            return { key: `${path}: ${m.ruleId} ${m.message}`, text: `${path}:${m.line} ${m.message} (${m.ruleId})` }
        })
    )

export const readPrettier = (output) =>
    output
        .split("\n")
        .filter((line) => /^(src|scripts)\//.test(line))
        .map((path) => ({ key: path, text: `${path} is not formatted` }))

/** Words that new code asks for and that are not in the English file: the app shows them as "[group.name]". */
export function missingWords(diff, words) {
    const found = diff
        .split("\n")
        .filter((line) => /^\+(?!\+\+ )/.test(line) && /translateText\(|\b(id|label|title|name|text|placeholder|tooltip)(=|: )/.test(line))
        .flatMap((line) => [...line.matchAll(/["'`]([a-z_]+)\.([a-z0-9_]+)["'`:]/gi)])
        .filter(([, group, name]) => typeof words[group] === "object" && !(name in words[group]))
    return [...new Set(found.map(([, group, name]) => `${group}.${name} is not in public/lang/en.json`))]
}

const short = (text = "", length = 900) => (text.length > length ? text.slice(0, length) + " ..." : text)

// The output goes to a file, not a pipe: svelte-check exits without waiting for a pipe,
// so the end is lost when this process is slow to read
export function run(repo, command, args, env = {}) {
    return new Promise((done) => {
        const { NODE_ENV: _, ...clean } = process.env // svelte-check reports false errors with it
        const folder = mkdtempSync(join(tmpdir(), "cjcrsg-check-"))
        const file = join(folder, "out")
        const fd = openSync(file, "w")
        const child = spawn(command, args, { cwd: repo, env: { ...clean, FORCE_COLOR: "0", NO_COLOR: "1", ...env }, stdio: ["pipe", fd, "pipe"] })
        closeSync(fd)
        let err = ""
        let ended = false
        const end = (code, error = err) => {
            if (ended) return // "close" also comes after "error"
            ended = true
            const out = readFileSync(file, "utf8")
            rmSync(folder, { recursive: true, force: true })
            done({ code, out, err: error })
        }
        child.stderr.on("data", (data) => (err += data))
        child.on("error", (error) => end(1, String(error)))
        child.on("close", (code) => end(code))
    })
}

/** A check that does not run at all is always a failure, never "nothing new". */
async function read(name, promise, reader) {
    const result = await promise
    try {
        const found = reader(result.out)
        if (result.code && !found.length) throw new Error("no result")
        return found
    } catch {
        return [{ key: `${name} did not run`, broken: true, text: `${name} did not run\n${short((result.err + result.out).trim().slice(-1200), 1200)}` }]
    }
}

async function checkAll(repo) {
    const npx = (...args) => run(repo, "npx", ["--no-install", ...args])
    const lint = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).scripts["lint:library"] || ""
    const eslint = lint.split("&&").find((part) => part.trim().startsWith("eslint"))

    const [tests, svelte, library, frontend, electron, server, format] = await Promise.all([
        read("vitest", npx(...VITEST, "src", "--reporter=json"), (out) => readVitest(out, repo)),
        read("svelte-check", npx("svelte-check", "--output", "machine"), (out) => {
            if (!/ COMPLETED /.test(out)) throw new Error("stopped")
            return readSvelteCheck(out)
        }),
        eslint ? read("eslint", npx(...eslint.trim().split(/\s+/), "-f", "json"), (out) => readEslint(out, repo)) : [],
        ...["svelte", "electron", "server"].map((part) => {
            const config = `config/typescript/tsconfig.${part}.json`
            return existsSync(join(repo, config)) ? read(`types of ${part}`, npx("tsc", "--noEmit", "-p", config), readTypes) : []
        }),
        read("prettier", npx("prettier", "--config", "config/formatting/.prettierrc.yaml", "--list-different", "src", "scripts"), readPrettier)
    ])
    return { tests, svelte, library, frontend, electron, server, format }
}

const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1e8 }).trim()

/** The result of the base commit, made once in a folder of its own. */
async function getBase(repo, commit) {
    const file = join(CACHE, `${commit}-${FORMAT}.json`)
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"))

    const tree = join(CACHE, `tree-${process.pid}`)
    mkdirSync(CACHE, { recursive: true })
    git(repo, "worktree", "add", "--detach", "--force", tree, commit)
    try {
        execFileSync("cp", ["-a", "--reflink=auto", join(repo, "node_modules"), tree])
        const result = await checkAll(tree)
        const broken = Object.values(result)
            .flat()
            .find((problem) => problem.broken)
        if (broken) throw new Error(`The checks do not run on ${commit}: ${broken.text}`)
        writeFileSync(file, JSON.stringify(result))
        return result
    } finally {
        git(repo, "worktree", "remove", "--force", tree)
    }
}

/** Some old tests fail now and then: a new failure counts when it fails again. */
async function failsAgain(repo, tests) {
    const files = [...new Set(tests.map((test) => test.path).filter(Boolean))]
    if (!files.length) return tests
    const again = await read("vitest", run(repo, "npx", ["--no-install", ...VITEST, ...files, "--reporter=json"]), (out) => readVitest(out, repo))
    const keys = new Set(again.map((test) => test.key))
    return tests.filter((test) => keys.has(test.key) || again.some((problem) => problem.broken))
}

export async function check(repo, base, { withApp = false, fix = false } = {}) {
    const started = Date.now()
    const commit = git(repo, "merge-base", base, "HEAD")
    const before = await getBase(repo, commit)
    const appTest = withApp ? import("./app.mjs").then((app) => app.appTest(repo)) : null
    const now = await checkAll(repo)

    const found = []
    for (const name of Object.keys(now)) {
        const fresh = newProblems(
            before[name].map((problem) => problem.key),
            now[name].map((problem) => problem.key)
        )
        let problems = fresh.map((key) => now[name].find((problem) => problem.key === key))
        if (name === "tests") problems = await failsAgain(repo, problems)
        if (name === "format" && fix && problems.length && !problems.some((problem) => problem.broken)) {
            const paths = problems.map((problem) => problem.key)
            const { code } = await run(repo, "npx", ["--no-install", "prettier", "--config", "config/formatting/.prettierrc.yaml", "--write", ...paths])
            if (!code) problems = []
        }
        found.push(...problems.map((problem) => problem.text))
    }

    for (const line of git(repo, "diff", commit, "--", "public/index.html").split("\n")) if (/^\+.*build\/bundle\.js/.test(line)) found.push("public/index.html has the build in it: git checkout public/index.html")
    for (const lang of ["en", "en_GB", "en_ZM"]) {
        try {
            JSON.parse(readFileSync(join(repo, `public/lang/${lang}.json`), "utf8"))
        } catch (err) {
            found.push(`public/lang/${lang}.json: ${err.message}`)
        }
    }

    if (!found.some((text) => text.startsWith("public/lang/en.json"))) {
        const untracked = git(repo, "ls-files", "--others", "--exclude-standard", "--", "src")
            .split("\n")
            .filter((path) => path && !path.includes(".test."))
        const added = untracked.flatMap((path) => readFileSync(join(repo, path), "utf8").split("\n").map((line) => `+${line}`)) // prettier-ignore
        const diff = [git(repo, "diff", commit, "--", "src", ":!*.test.ts"), ...added].join("\n")
        found.push(...missingWords(diff, JSON.parse(readFileSync(join(repo, "public/lang/en.json"), "utf8"))))
    }

    const app = await appTest
    if (app?.failed) found.push(`The app test failed\n${app.failed}`)
    return { found, seconds: Math.round((Date.now() - started) / 1000), app: Boolean(app) }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
    const value = (name, other) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : other)
    const repo = resolve(value("--repo", join(fileURLToPath(import.meta.url), "../../../..")))
    const { found, seconds, app } = await check(repo, value("--base", "origin/main"), { withApp: process.argv.includes("--app"), fix: process.argv.includes("--fix") })
    if (found.length) console.log(found.join("\n\n"))
    console.log(found.length ? `\n${found.length} new problems (${seconds} s)` : `Nothing new: tests, types, format${app ? ", app test" : ""} (${seconds} s)`)
    process.exit(found.length ? 1 : 0)
}
