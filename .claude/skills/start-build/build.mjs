#!/usr/bin/env node
// Builds what a plan says, without an AI that watches: one small session per step, the checks after each one, then another session that looks
// at the real app. What is done is kept in <folder>/build/state.json, so the same command goes on after a stop.
//   node build.mjs <folder>                 build (the folder has plan.md and its sketches)
//   node build.mjs <folder> --check         only say what is missing in the plan
//   node build.mjs <folder> --status        what is done, and what it cost
//   node build.mjs <folder> --answer "..."  go on after a question
//   node build.mjs <folder> --stop          stop a running build, its changes stay
// The branch in the plan can have commits already, also in a worktree: the build goes on after them. In the plan a step
// that is built already has only "covers" and "done: <commit>". Its rows are looked at in the app like the others.
// The app itself is not tested: the owner sees it in a demo. --look adds the long test, a session that goes through the real app next to the
// sketches, and the app test. Only when the owner asks for it.
// Also: --only <step>, --no-push, and for a test --repo <folder> with --base <commit> (build right there, on a new branch), --find (look
// at the app and stop before the repairs), --checker <model> and --reader <model>.

import { execFileSync, spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { running, start, stop } from "./app.mjs"
import { builderText, checkerText, findWorktree, forReader, markProgress, newestCopy, parsePlan, parseReport, planProblems, pullToJoin, putPart, reportProblems, versionProblem } from "./plan.mjs"

const argv = process.argv.slice(2)
const inApp = argv.includes("--look") || argv.includes("--find") // the long test in the real app
const flag = (name) => argv.includes(name)
const value = (name) => (flag(name) ? argv[argv.indexOf(name) + 1] : undefined)

const EXIT = { done: 0, question: 2, checks: 3, blocked: 4, plan: 5 }
const HERE = dirname(fileURLToPath(import.meta.url))
const FIXES = 2 // how often a session gets its mistakes back
const CHECKER = { model: value("--checker") || "sonnet", effort: "medium" } // looks at the app, and again after the repairs
const READER = { model: value("--reader") || "opus", effort: "medium" } // reads the change once, without the app
const ROWS = 12 // for one session that looks at the app: a longer one costs more for each row, and looks less well
const MAX_COST = "8" // dollars for one session, against one that runs in circles

const folder = argv[0] && !argv[0].startsWith("--") ? resolve(argv[0]) : null
if (!folder || !existsSync(join(folder, "plan.md"))) finish("plan", "Usage: node build.mjs <folder with plan.md> (see the start of build.mjs)")

const out = join(folder, "build")
const statePath = join(out, "state.json")
const lockPath = join(out, "pid")
const state = { steps: {}, sessions: [], checked: [], seconds: 0, ...(existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {}) }
const save = () => writeFileSync(statePath, JSON.stringify(state, null, 4))
let since = Date.now()
let child = null
let ownApp = false

const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1e8 }).trim()
const mainRepo = value("--repo") ? resolve(value("--repo")) : dirname(git(HERE, "rev-parse", "--path-format=absolute", "--git-common-dir"))
const readPlan = () => parsePlan(readFileSync(join(folder, "plan.md"), "utf8"))
const say = (text) => console.log(`${new Date().toTimeString().slice(0, 5)} ${text}`)

/** The main folder can have older instructions than the branch that is built: then the newer script does the work. */
function useNewestScript() {
    if (value("--repo")) return
    const { branch } = readPlan()
    const place = ".claude/skills/start-build"
    const getCopy = (repo) => ({ repo, tree: git(repo, "rev-parse", `HEAD:${place}`), changed: Number(git(repo, "log", "-1", "--format=%ct", "--", place)) })
    const others = [mainRepo, branch && findWorktree(git(mainRepo, "worktree", "list", "--porcelain"), branch)].filter((repo) => repo && existsSync(join(repo, place, "build.mjs")))
    const own = getCopy(git(HERE, "rev-parse", "--show-toplevel"))
    const newest = newestCopy(
        own,
        others.map(getCopy).filter((copy) => copy.tree !== own.tree)
    ) // the same text: stay on this branch
    const script = join(newest.repo, place, "build.mjs")
    if (script === join(HERE, "build.mjs")) return
    say(`Using the newer script in ${newest.repo}`)
    process.exit(spawnSync(process.execPath, [script, ...argv], { stdio: "inherit" }).status ?? 1)
}
useNewestScript()

function finish(result, text) {
    console.log(text)
    process.exit(EXIT[result])
}

class Stop extends Error {
    constructor(result, text) {
        super(text)
        this.result = result
    }
}

function status() {
    const cost = (sessions) => sessions.reduce((sum, session) => sum + session.cost, 0)
    const lines = state.sessions.filter((session) => session.cost).map((s) => `- ${s.name} (${s.model}, ${s.effort}): $${s.cost.toFixed(2)}, ${Math.round(s.seconds / 60)} min${s.fixes ? `, sent back ${s.fixes} times` : ""}`)
    const minutes = Math.round((state.seconds + (Date.now() - since) / 1000) / 60)
    return [...lines, `In all: $${cost(state.sessions).toFixed(2)}, ${minutes} min`, state.tree && `Code: ${state.tree} (${state.branch})`, state.pr && `Pull request: ${state.pr}`].filter(Boolean).join("\n")
}

/** The folder to build in, on its own branch, with its own modules. */
function prepareTree(plan) {
    if (state.tree && existsSync(state.tree)) return
    state.branch = plan.branch
    if (value("--repo")) {
        state.tree = mainRepo
        state.base = git(mainRepo, "rev-parse", value("--base") || "HEAD")
        git(mainRepo, "checkout", "-q", "-B", plan.branch, plan.steps.some((step) => step.done) ? "HEAD" : state.base)
        return save()
    }

    git(mainRepo, "fetch", "-q", "origin", "main")
    const known = git(mainRepo, "branch", "--list", plan.branch)
    const open = findWorktree(git(mainRepo, "worktree", "list", "--porcelain"), plan.branch)
    const tree = open || join(mainRepo, ".claude/worktrees", plan.branch.replace(/^.*\//, ""))
    if (open) {
        // work that was started in another way: it goes on after the commits that are there
        const left = git(open, "status", "--porcelain")
        if (left) throw new Stop("blocked", `${open} has changes that are not committed. Commit them first, or take them away:\n${left}`)
    } else if (existsSync(tree)) throw new Stop("blocked", `${tree} exists, but it is not on the branch ${plan.branch}`)
    else git(mainRepo, "worktree", "add", "-q", ...(known ? [tree, plan.branch] : ["-b", plan.branch, "--no-track", tree, "origin/main"]))
    state.tree = tree
    const main = git(tree, "merge-base", "origin/main", "HEAD")
    const before = Number(git(tree, "rev-list", "--count", `${main}..HEAD`))
    // commits of another plan on the same branch are not looked at again
    state.base = plan.steps.some((step) => step.done) ? main : git(tree, "rev-parse", "HEAD")
    if (before) say(`Going on after ${before} commits on ${plan.branch}`)

    const lock = (repo) => readFileSync(join(repo, "package-lock.json"), "utf8")
    if (!existsSync(join(state.tree, "node_modules"))) {
        const copy = existsSync(join(mainRepo, "node_modules")) && lock(mainRepo) === lock(state.tree)
        if (copy) execFileSync("cp", ["-a", "--reflink=auto", join(mainRepo, "node_modules"), state.tree])
        else execFileSync("npm", ["ci"], { cwd: state.tree, stdio: "ignore" })
    }
    save()
}

/** Only what a build needs: four tools, our own instructions, and no connectors, skills, hooks or memory. */
async function ask(session, prompt, promptFile) {
    const file = join(out, `${session.id}.json`)
    const env = { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", FORCE_PROMPT_CACHING_5M: "1", APP_PICTURES: out }
    for (const name of ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_EFFORT", "NODE_ENV"]) delete env[name]
    const options = [...["--model", session.model, "--effort", session.effort, "--permission-mode", "auto", "--tools", "Bash,Read,Edit,Write"], ...["--strict-mcp-config", "--setting-sources", "project", "--settings", '{"disableAllHooks":true}', "--disable-slash-commands"], ...["--max-budget-usd", MAX_COST, "--add-dir", folder, "--append-system-prompt-file", promptFile]]
    if (session.sessionId) options.push("--resume", session.sessionId)

    // this one waits when the usage limit is reached, and goes on in the same session
    const waits = join(homedir(), ".claude/scripts/claude-wait.sh")
    const [command, args] = existsSync(waits) ? [waits, [file, prompt, ...options]] : ["bash", ["-c", 'out=$1; shift; claude -p "$@" --output-format json </dev/null >"$out" 2>"$out.err"', "-", file, prompt, ...options]]
    const asked = Date.now()
    await new Promise((done) => {
        child = spawn(command, args, { cwd: state.tree, env, stdio: "ignore", detached: true })
        child.on("error", done)
        child.on("close", done)
    })
    child = null

    session.seconds += (Date.now() - asked) / 1000
    session.at = Date.now()
    const text = existsSync(file) ? readFileSync(file, "utf8") : ""
    let result
    try {
        result = JSON.parse(text)
    } catch {
        save()
        throw new Stop("blocked", `The session "${session.name}" gave no result.\n${existsSync(file + ".err") ? readFileSync(file + ".err", "utf8").slice(-800) : ""}`)
    }
    session.sessionId = result.session_id
    session.cost = result.total_cost_usd || session.cost // counted from the start of the session, also after it was resumed
    session.denied = [...(session.denied || []), ...(result.permission_denials || []).map((denial) => JSON.stringify(denial.tool_input).slice(0, 200))]
    session.answer = String(result.result || "").trim()
    save()
    if (result.is_error || result.subtype !== "success") throw new Stop("blocked", `The session "${session.name}" stopped: ${result.subtype} ${session.answer.slice(0, 600)}`)

    const question = /(?:^|\n)\W*QUESTION\W*([\s\S]*)/.exec(session.answer)
    if (question) {
        state.question = { session: session.id, text: question[1].trim() }
        save()
        throw new Stop("question", `Question from "${session.name}":\n${state.question.text}\n\nGo on with: --answer "..."`)
    }
}

function getSession(id, name, { model, effort }) {
    let session = state.sessions.find((found) => found.id === id)
    if (!session) state.sessions.push((session = { id, name, model, effort, cost: 0, seconds: 0, fixes: 0 }))
    return session
}

/** Gives the answer of the owner to a session that asked, else the first prompt, or tells it to go on after a stop. */
async function begin(session, prompt, promptFile) {
    if (state.question?.session === session.id) {
        const answer = value("--answer")
        if (!answer) throw new Stop("question", `Still waiting for an answer:\n${state.question.text}`)
        delete state.question
        return ask(session, `The owner's answer: ${answer}\nGo on with your work.`, promptFile)
    }
    const left = git(state.tree, "status", "--porcelain")
    return ask(session, session.sessionId ? "Go on where you stopped." : left ? `${prompt} An earlier session was stopped halfway: look at \`git status\` and \`git diff\` first, and use what is good.` : prompt, promptFile)
}

function runCheck(...extra) {
    return new Promise((done) => {
        child = spawn("node", [join(HERE, "check.mjs"), "--repo", state.tree, "--base", state.base, "--fix", ...extra], { detached: true })
        let text = ""
        child.stdout.on("data", (data) => (text += data))
        child.stderr.on("data", (data) => (text += data))
        child.on("close", (code) => {
            child = null
            done({ ok: code === 0, text: text.trim() })
        })
    })
}

/** One more message to a session, or the owner's answer when it still waits for that. */
const tell = (session, prompt) => (state.question?.session === session.id ? begin : ask)(session, prompt, join(out, `${session.id}.md`))

/** Runs the checks, and lets the session that `getOne` gives repair what is new. */
async function checksPass(getOne, ...extra) {
    // the app test stops at its first mistake, so it can need one more time
    const last = extra.includes("--app") ? FIXES + 1 : FIXES
    for (let round = 0; ; round++) {
        const { ok, text } = await runCheck(...extra)
        say(text.split("\n").pop())
        if (ok) return
        writeFileSync(join(out, "checks.txt"), text)
        if (round === last) throw new Stop("checks", `The checks still fail after ${last} repairs of "${getOne().name}":\n${text.slice(0, 3000)}`)
        const session = getOne()
        session.fixes++
        await tell(session, `The checks found new problems. Repair the cause, and do not weaken a test or a check. End with DONE.\n\n${text.slice(0, 9000)}`)
    }
}

function commit(message) {
    git(state.tree, "checkout", "--", "public/index.html")
    if (!git(state.tree, "status", "--porcelain")) return false
    const odd = git(state.tree, "ls-files", "--others", "--exclude-standard").split("\n").filter((path) => path && !/^(src|public|docs|config|scripts|\.github)\//.test(path)) // prettier-ignore
    if (odd.length) throw new Stop("blocked", `There are new files at a place where they do not belong: ${odd.join(", ")}`)
    git(state.tree, "add", "-A")
    git(state.tree, "commit", "-q", "-m", message)
    return true
}

/** A step that is finished, or that a session has worked on: its prompt was written when the code was still as in the plan. */
function hasBegun({ number }) {
    if (state.steps[number]) return true
    const session = state.sessions.find((found) => found.id === `step-${number}`)
    return !!session && existsSync(join(out, `${session.id}.md`)) && !!(session.sessionId || git(state.tree, "status", "--porcelain"))
}

async function buildStep(plan, step) {
    const session = getSession(`step-${step.number}`, `Step ${step.number}: ${step.name}`, step)
    const promptFile = join(out, `${session.id}.md`)
    if (!hasBegun(step)) {
        const [rules, agents] = [join(HERE, "builder.md"), join(state.tree, "AGENTS.md")].map((path) => readFileSync(path, "utf8"))
        writeFileSync(promptFile, builderText(plan, step, { folder, repo: state.tree, rules, agents }))
    }
    say(`${session.name} (${step.model}, ${step.effort})`)
    await begin(session, "Do your step.", promptFile)
    await checksPass(() => session)
    if (!commit(step.commit)) throw new Stop("blocked", `"${session.name}" changed nothing: ${session.answer.slice(0, 600)}`)

    const changed = git(state.tree, "diff", "--name-only", "HEAD~1").split("\n")
    state.steps[step.number] = { commit: git(state.tree, "rev-parse", "HEAD"), said: session.answer, outside: changed.filter((path) => !step.files.includes(path)) }
    save()
    markProgress(folder, Object.keys(state.steps))
}

/**
 * Who repairs what is found later: a new, small session. To wake one that waited longer than the 5 minutes of the cache costs more: its whole
 * conversation is sent and paid once more.
 */
function getRepairer(plan) {
    const known = state.sessions.filter((session) => session.id.startsWith("step-repairs"))
    const last = known.at(-1)
    if (last && (!last.sessionId || state.question?.session === last.id || Date.now() - last.at < 4 * 60_000)) return last
    const number = known.length + 1
    const session = getSession(`step-repairs-${number}`, number > 1 ? `Repairs (${number})` : "Repairs", { model: "sonnet", effort: "medium" })
    const [rules, agents] = [join(HERE, "builder.md"), join(state.tree, "AGENTS.md")].map((path) => readFileSync(path, "utf8"))
    const files = git(state.tree, "diff", "--name-only", state.base).split("\n")
    const step = { name: "Repairs", files, code: [], covers: [], task: `The work is finished, in the commits after ${state.base}. You get mistakes that were found in it. Repairs that are not committed yet are in \`git diff\`: keep them.` }
    writeFileSync(join(out, `${session.id}.md`), builderText(plan, step, { folder, repo: state.tree, rules, agents }))
    return session
}

/** The change without what says nothing: tests, removed files, pictures, and the same words in the other two English files. */
const diffSince = (commit) => git(state.tree, "diff", "-M", "--irreversible-delete", commit, "--", ".", ":!public/lang/en_GB.json", ":!public/lang/en_ZM.json", ":!package-lock.json", ":!*.test.ts", ":!docs", ":!*.png") // prettier-ignore

/** The report of all looks at the app, for the owner and the pull request. */
function joinReports() {
    const all = (state.looks || []).map((one) => one.report).filter((path) => path && existsSync(path)) // prettier-ignore
    writeFileSync(join(out, "report.md"), all.map((path) => readFileSync(path, "utf8").trim()).join("\n\n") + "\n")
}

async function startApp() {
    const other = running()
    if (other && other.repo !== state.tree) throw new Stop("blocked", `A hidden copy of ${other.repo} is running. Only one at a time: wait for it, or stop it with app.mjs stop.`)
    ownApp = true
    await start(state.tree)
}

/** One session finds, a cheap one repairs everything at once, and a new small one looks at the repairs. No session does two of these: its conversation would only get longer. */
async function look(plan, rows) {
    const round = (state.looks ||= []).filter((one) => one.done).length + 1
    const looked = (state.looks[round - 1] ||= {})
    const name = round > 1 ? ` (${round})` : ""
    const report = join(out, `report-${round}.md`)
    const review = join(out, `review-${round}.md`)
    const [rules, agents] = [join(HERE, "checker.md"), join(state.tree, "AGENTS.md")].map((path) => readFileSync(path, "utf8"))
    const files = { folder, out, repo: state.tree, rules, agents, report, review, app: join(HERE, "app.mjs") }

    const read = getSession(`read-${round}`, `Read the change${name}`, READER)
    if (!read.done) {
        const diff = diffSince(state.read || state.base)
        const promptFile = join(out, `${read.id}.md`)
        if (!read.sessionId) writeFileSync(promptFile, checkerText("Read the change", plan, [], { ...files, diff }))
        say(`${read.name} (${read.model}, ${read.effort})`)
        if (diff) await begin(read, "Read the change.", promptFile)
        Object.assign(read, { done: true })
        state.read = git(state.tree, "rev-parse", "HEAD")
        save()
    }

    const complete = async (session, file, path, wanted) => {
        const getProblems = () => (existsSync(path) ? reportProblems(parseReport(readFileSync(path, "utf8")), wanted, out) : ["there is no report"])
        for (let i = 0; getProblems().length; i++) {
            if (i === FIXES) throw new Stop("blocked", `The report is not complete: ${getProblems().join("; ")}`)
            await ask(session, `The report is not complete:\n- ${getProblems().join("\n- ")}`, file)
        }
    }

    // each group of rows gets its own session and fresh data, and all mistakes are repaired together
    const size = Math.ceil(rows.length / Math.ceil(rows.length / ROWS))
    const groups = Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
    const parts = groups.map((_, i) => join(out, `report-${round}-${i + 1}.md`))
    for (const [i, group] of inApp ? groups.entries() : []) {
        const checker = getSession(`check-${round}-${i + 1}`, `Look at the app${name}, ${group[0].id} to ${group.at(-1).id}`, CHECKER)
        if (checker.done) continue
        const promptFile = join(out, `${checker.id}.md`)
        await startApp()
        if (!checker.sessionId) writeFileSync(promptFile, checkerText("Look", plan, group, { ...files, report: parts[i] }))
        say(`${checker.name} (${checker.model}, ${checker.effort})`)
        await begin(checker, "Check the finished work.", promptFile)
        await complete(checker, promptFile, parts[i], group)
        checker.done = true
        save()
    }
    const getOpen = (path) => (existsSync(path) ? parseReport(readFileSync(path, "utf8")).open : [])
    if (!looked.found) {
        writeFileSync(report, parts.filter((path) => existsSync(path)).map((path) => readFileSync(path, "utf8").trim()).join("\n\n") + "\n") // prettier-ignore
        Object.assign(looked, { report, found: [...getOpen(report), ...getOpen(review)], repaired: 0 })
        save()
    }
    if (flag("--find")) throw new Stop("done", `Found:\n- ${looked.found.join("\n- ")}`)

    while (looked.found.length && looked.repaired < FIXES) {
        const again = getSession(`again-${round}-${looked.repaired + 1}`, `Look at the repairs${name}`, CHECKER)
        const mistakes = `- ${looked.found.join("\n- ")}`
        if (!again.started) {
            say(`To repair: ${looked.found.length} mistakes`)
            const repairer = getRepairer(plan)
            repairer.fixes++
            await tell(repairer, `Somebody checked the finished work and found these mistakes. Find the cause of each and repair it, with a test where it is logic. If one is not a mistake, leave it and say why. End with DONE.\n\n${mistakes}`) // prettier-ignore
            again.started = true
            save()
        }
        if (!inApp) {
            // nobody looks again: the owner confirms it in the demo, and the report says so
            const repaired = [readFileSync(report, "utf8"), existsSync(review) ? readFileSync(review, "utf8") : ""].join("\n").replace(/^- open:/gim, "- fixed:").replace(/^(\|[^|]*\|) *open *\|/gim, "$1 fixed |") // prettier-ignore
            writeFileSync(report, `${repaired.trim()}\n\nThe one who repaired it said: ${state.sessions.filter((session) => session.id.startsWith("step-repairs")).at(-1)?.answer || ""}\n`)
            looked.found = []
            break
        }
        await startApp()
        const againFile = join(out, `${again.id}.md`)
        const touched = rows.filter((row) => new RegExp(`\\b${row.id}\\b`).test(mistakes))
        if (!again.sessionId) writeFileSync(againFile, checkerText("Look again", plan, touched, { ...files, mistakes, diff: diffSince("HEAD").slice(0, 60_000) }))
        await begin(again, "Look at the repairs.", againFile)
        await complete(again, againFile, report, rows)
        looked.found = getOpen(report)
        looked.repaired++
        save()
    }
    await stop()
    await checksPass(() => getRepairer(plan))
    commit("fix: what was found in the finished app")
    joinReports()
    looked.done = true
    state.checked.push(...rows.map((row) => row.id))
    save()
}

function pulls(cwd, ...args) {
    // without --repo, gh takes the project that this one is a fork of
    const address = git(cwd, "remote", "get-url", "origin")
    const repo = address.replace(/^.*[:/]([^/]+\/[^/]+?)(\.git)?\/?$/, "$1")
    return execFileSync("gh", ["pr", ...args, "--repo", repo], { cwd, encoding: "utf8" }).trim()
}

/** The owner: "create just one PR". A new branch next to an open pull request is refused. */
function checkOnePull({ branch }) {
    if (value("--repo") || flag("--no-push")) return
    const other = pullToJoin(JSON.parse(pulls(mainRepo, "list", "--author", "@me", "--state", "open", "--json", "number,headRefName")), branch)
    if (other) finish("plan", `Pull request ${other.number} is still open, and there is only one at a time. Put "branch: ${other.headRefName}" in the plan: the build then goes into it.`)
}

/** Looks at what is committed: that is what gets pushed. */
function checkVersion() {
    git(state.tree, "fetch", "-q", "origin", "main")
    const read = (ref, path) => git(state.tree, "show", `${ref}:${path}`)
    const getVersion = (ref) => JSON.parse(read(ref, "package.json")).version
    const changelog = git(state.tree, "ls-tree", "--name-only", "HEAD", "docs/CHANGELOG.md") ? read("HEAD", "docs/CHANGELOG.md") : ""
    const problem = versionProblem(getVersion("HEAD"), getVersion("origin/main"), changelog)
    if (problem) throw new Stop("checks", problem)
}

function publish(plan) {
    checkVersion()
    const gh = (...args) => pulls(state.tree, ...args)
    git(state.tree, "push", "-q", "-u", "origin", state.branch)
    const report = existsSync(join(out, "report.md")) ? readFileSync(join(out, "report.md"), "utf8") : ""
    const seen = parseReport(report).rows
    const words = { ok: "seen in the app", fixed: "repaired, not looked at again", open: "open" }
    const rows = plan.rows.map(({ id, what }) => {
        const result = seen.find((row) => row.id === id)?.result
        return `- ${what}: ${inApp ? result || "not looked at" : words[result] || result || "not looked at yet"}`
    })
    const text = `${plan.owner}\n\n## ${inApp ? "Looked at in the app" : "To confirm in the demo"}\n\n${rows.join("\n")}\n\n${forReader(report).join("\n")}`

    // one branch is one pull request, also when another plan made it
    const [known] = JSON.parse(gh("list", "--head", state.branch, "--state", "open", "--json", "url,body"))
    const body = join(out, "pull-request.md")
    writeFileSync(body, putPart(known?.body || "", plan.title, text))
    if (known) gh("edit", known.url, "--body-file", body)
    state.pr = known?.url || gh("create", "--base", "main", "--head", state.branch, "--title", plan.steps.length === 1 ? plan.steps[0].commit : `feat: ${plan.title}`, "--body-file", body).split("\n").pop() // prettier-ignore
    save()
}

async function main() {
    let plan = readPlan()
    prepareTree(plan)
    plan.steps.forEach((step) => !state.steps[step.number] && rmSync(join(out, `step-${step.number}.json`), { force: true }))

    // the plan is read again before each step: the owner can change what is not built yet
    for (let step; (step = readPlan().steps.find((next) => !next.done && !state.steps[next.number] && (!value("--only") || next.number === value("--only"))));) {
        plan = readPlan()
        const problems = planProblems(
            plan,
            folder,
            state.tree,
            plan.steps.filter(hasBegun).map((begun) => begun.number)
        )
        if (problems.length) throw new Stop("plan", `The plan has gaps:\n- ${problems.join("\n- ")}`)
        await buildStep(plan, step)
    }
    if (value("--only")) return

    const rows = plan.rows.filter((row) => !state.checked.includes(row.id))
    if (rows.length) await look(plan, rows)

    if (inApp && state.tested !== git(state.tree, "rev-parse", "HEAD")) {
        await checksPass(() => getRepairer(plan), "--app")
        commit("fix: the app test")
        state.tested = git(state.tree, "rev-parse", "HEAD")
        save()
    }
    if (!flag("--no-push")) publish(plan)
}

const lockedBy = existsSync(lockPath) ? Number(readFileSync(lockPath, "utf8")) : 0
const isBuild = (pid) => existsSync(`/proc/${pid}/cmdline`) && readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("build.mjs")
const stopChild = () => {
    try {
        if (child) process.kill(-child.pid, "SIGTERM")
    } catch {
        // it ended already
    }
}

if (flag("--status")) finish("done", `${lockedBy && isBuild(lockedBy) ? "Running." : "Not running."}\n${status()}`)
if (flag("--stop")) {
    if (lockedBy && isBuild(lockedBy)) process.kill(lockedBy, "SIGTERM")
    finish("done", lockedBy && isBuild(lockedBy) ? "Stopped. The same command goes on." : "It was not running.")
}
if (lockedBy && isBuild(lockedBy)) finish("blocked", "This plan is being built already.")

/** Where the code of the plan can be looked up now: a branch that is only half built has files that the main folder does not have. */
function codeFolder({ branch }) {
    if ((state.tree && existsSync(state.tree)) || !branch) return null // looked up before each step
    if (value("--repo")) return mainRepo
    return findWorktree(git(mainRepo, "worktree", "list", "--porcelain"), branch) || (git(mainRepo, "branch", "--list", branch) ? null : mainRepo)
}

const problems = planProblems(readPlan(), folder, codeFolder(readPlan()))
if (problems.length) finish("plan", `The plan has gaps:\n- ${problems.join("\n- ")}`)
checkOnePull(readPlan())
if (flag("--check")) finish("done", `The plan is complete: ${readPlan().steps.length} steps, ${readPlan().rows.length} rows to check.`)

mkdirSync(out, { recursive: true })
writeFileSync(lockPath, String(process.pid))
for (const signal of ["SIGTERM", "SIGINT"])
    process.on(signal, async () => {
        stopChild()
        await end("blocked", "Stopped. What is written stays in the folder, and the same command goes on.")
    })

async function end(name, text) {
    if (ownApp) await stop()
    state.seconds += (Date.now() - since) / 1000
    save()
    rmSync(lockPath, { force: true })
    since = Date.now() // the time until now is in the state
    console.log([text, "", status(), existsSync(join(out, "report.md")) && `Report: ${join(out, "report.md")}`].filter((line) => line !== false).join("\n"))
    process.exit(EXIT[name] ?? 1)
}

let result = ["done", ""]
try {
    await main()
} catch (err) {
    result = err instanceof Stop ? [err.result, err.message] : ["blocked", err.stack]
}
await end(result[0], result[1] || "Finished.")
