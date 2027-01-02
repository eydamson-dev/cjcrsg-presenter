// Reads a build plan, says what is missing in it, and makes the text that a session starts with. No side effects here.

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { hasNotes, isNewer, isNormalVersion } from "../../../scripts/changelog.mjs"

export const MODELS = ["haiku", "sonnet", "opus"]
export const EFFORTS = ["low", "medium", "high"]
export const RESULTS = ["ok", "fixed", "open", "choose", "not checked"]
const MAX_CODE = 120_000 // characters of included code per step, about 30,000 tokens

/** @returns {{title: string, branch: string, owner: string, rules: string, rows: {id: string, what: string, sketch: string, how: string}[], steps: any[]}} */
export function parsePlan(text) {
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text)
    const head = Object.fromEntries((front?.[1] || "").split("\n").map((line) => [line.slice(0, line.indexOf(":")).trim(), unquote(line.slice(line.indexOf(":") + 1))]))
    const parts = sections(text.slice(front?.[0].length || 0), "## ")

    const rows = tableRows(parts["Acceptance"] || "").map(([id, what, sketch, how]) => ({ id, what, sketch: (sketch || "").replace(/`/g, ""), how: how || "" }))
    const steps = Object.entries(sections(parts["Steps"] || "", "### ")).map(([heading, body]) => {
        const [, number, name] = /^(\S+?)\.?\s+(.*)$/.exec(heading) || [null, "", heading]
        const fields = {}
        const lines = body.split("\n")
        while (lines.length) {
            const field = /^- (model|effort|covers|files|code|commit|done):\s*(.*)$/.exec(lines[0])
            if (!field && lines[0].trim()) break
            if (field) fields[field[1]] = field[2].trim()
            lines.shift()
        }
        return {
            number,
            name,
            model: fields.model || "",
            effort: fields.effort || "",
            commit: unquote(fields.commit || ""),
            done: fields.done || "", // built before, in another way: the commit
            covers: list(fields.covers),
            files: list(fields.files),
            code: list(fields.code),
            task: lines.join("\n").trim()
        }
    })

    return { title: head.title || "", branch: head.branch || "", owner: parts["Owner"] || "", rules: parts["Rules"] || "", rows, steps }
}

/**
 * Everything that would make a session guess. `repo` is null when the code cannot be checked.
 * The code of steps that have `begun` is not looked up again: they can have moved or deleted it.
 */
export function planProblems(plan, folder, repo, begun = []) {
    const problems = []
    const need = (ok, text) => ok || problems.push(text)

    need(plan.title, "title is missing")
    need(/^[a-z0-9][\w./-]*$/i.test(plan.branch) && !["main", "master"].includes(plan.branch), "branch is missing or not usable")
    need(plan.owner, "## Owner is empty: the owner's words and decisions")
    need(plan.rows.length, "## Acceptance has no rows")
    need(plan.steps.length, "## Steps has no steps")

    const ids = plan.rows.map((row) => row.id)
    ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => problems.push(`${id} is in ## Acceptance twice`))
    for (const row of plan.rows) {
        need(row.what && row.how, `${row.id}: say what was accepted and how to see it in the app`)
        need(!row.sketch || row.sketch === "-" || existsSync(join(folder, row.sketch)), `${row.id}: no picture ${row.sketch} in the folder of the plan`)
        need(
            plan.steps.some((step) => step.covers.includes(row.id)),
            `${row.id}: no step covers it`
        )
    }

    const numbers = plan.steps.map((step) => step.number)
    numbers.filter((n, i) => numbers.indexOf(n) !== i).forEach((n) => problems.push(`two steps have number ${n}`))
    for (const step of plan.steps) {
        const at = `step ${step.number}`
        step.covers.filter((id) => !ids.includes(id)).forEach((id) => problems.push(`${at}: ${id} is not in ## Acceptance`))
        if (step.done) continue
        need(MODELS.includes(step.model), `${at}: model is one of ${MODELS.join(", ")}`)
        need(EFFORTS.includes(step.effort), `${at}: effort is one of ${EFFORTS.join(", ")}`)
        need(step.commit, `${at}: commit message is missing`)
        need(step.files.length, `${at}: files is empty`)
        need(step.task.length > 40, `${at}: says nothing about what to do`)
        if (!repo || begun.includes(step.number)) continue
        let size = 0
        for (const spec of step.code) {
            try {
                size += readCode(repo, spec).text.length
            } catch (err) {
                problems.push(`${at}: ${err.message}`)
            }
        }
        need(size <= MAX_CODE, `${at}: ${size} characters of code is too much (${MAX_CODE}): name the parts, or split the step`)
    }

    const open = [plan.owner, plan.rules, ...plan.steps.map((step) => step.task), ...plan.rows.map((row) => row.what + row.how)].join("\n")
    for (const mark of open.match(/\b(TODO|TBD)\b|\?\?\?|<[a-z][^<>\n]* here>/g) || []) problems.push(`still open in the plan: ${mark}`)
    return problems
}

/**
 * A part of a file: `path`, `path:10-80`, `path#name` (a function, type or value), and for Svelte `path#script`, `#markup`, `#style`.
 * @returns {{path: string, from: number, to: number, text: string}}
 */
export function readCode(repo, spec) {
    const [, path, from, to, name] = /^([^:#]+)(?::(\d+)-(\d+))?(?:#(.+))?$/.exec(spec) || []
    if (!path) throw new Error(`cannot read "${spec}"`)
    if (!existsSync(join(repo, path))) throw new Error(`there is no ${path}`)
    const lines = readFileSync(join(repo, path), "utf8").split("\n")

    let range = [1, lines.length]
    if (from) range = [Number(from), Math.min(Number(to), lines.length)]
    else if (name) range = findPart(lines, name)
    if (!range || range[0] > range[1]) throw new Error(`"${spec}" is not in the file`)
    return { path, from: range[0], to: range[1], text: lines.slice(range[0] - 1, range[1]).join("\n") }
}

/** The files are formatted, so a part ends at the first closing line with the same indentation. */
export function findPart(lines, name) {
    const find = (pattern, start = 0) => lines.findIndex((line, i) => i >= start && pattern.test(line))
    if (name === "script" || name === "style") {
        const start = find(new RegExp(`^<${name}\\b`))
        return start < 0 ? null : [start + 1, find(new RegExp(`^</${name}>`), start) + 1]
    }
    if (name === "markup") {
        const start = find(/^<\/script>/) + 1
        const end = find(/^<style\b/)
        return [start + 1, end < 0 ? lines.length : end]
    }

    const word = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const kinds = "(?:async )?function\\*?|const|let|var|class|interface|type|enum"
    let start = find(new RegExp(`^\\s*(?:export )?(?:default )?(?:declare )?(?:${kinds}) ${word}(?![\\w$])`))
    if (start < 0) start = find(new RegExp(`^\\s*(?:(?:private|public|static|async|readonly) )*["']?${word}["']?\\s*[:=(]`))
    if (start < 0) return null

    const indent = /^\s*/.exec(lines[start])[0]
    if (!/[{([]\s*$/.test(lines[start])) {
        // one line, or a value that goes on with deeper lines
        let end = start
        while (lines[end + 1]?.startsWith(indent + "    ")) end++
        return [start + 1, end + 1]
    }
    const end = lines.findIndex((line, i) => i > start && line.startsWith(indent) && /^[})\]]/.test(line.slice(indent.length)) && !/[{([]\s*$/.test(line))
    return end < 0 ? null : [start + 1, end + 1]
}

/** The folder where a branch is checked out, from `git worktree list --porcelain`. */
export function findWorktree(list, branch) {
    const entry = list.split("\n\n").find((text) => text.split("\n").includes(`branch refs/heads/${branch}`))
    return entry ? entry.split("\n")[0].replace("worktree ", "") : null
}

/** The copy of these scripts that was changed last: the owner's newest instructions count, on whatever branch they are. */
export const newestCopy = (own, others) => others.reduce((best, copy) => (copy.changed > best.changed ? copy : best), own)

/** The parts of AGENTS.md that help to write code. The rest is about sessions. */
export const projectRules = (agents) =>
    ["Words", "Where things are", "Rules from the owner", "Traps in the code"]
        .map((name) => [name, sections(agents, "## ")[name]])
        .filter(([, body]) => body)
        .map(([name, body]) => `## ${name}\n\n${body}`)
        .join("\n\n")

const rowText = (row, folder) => `- **${row.id}** ${row.what}\n  How to see it: ${row.how}${row.sketch && row.sketch !== "-" ? `\n  Sketch: ${join(folder, row.sketch)}` : ""}`

export function builderText(plan, step, { folder, repo, rules, agents }) {
    const rows = plan.rows.filter((row) => step.covers.includes(row.id))
    const code = step.code.map((spec) => readCode(repo, spec)).map((part) => `### ${part.path} (lines ${part.from} to ${part.to})\n\`\`\`\n${part.text}\n\`\`\``)
    const others = plan.steps.filter((other) => other !== step).map((other) => `- Step ${other.number}: ${other.name}${other.done ? ` (built before, in ${other.done})` : ""}`)

    return join2([rules, `# The project\n\n${projectRules(agents)}`, `# What the owner wants: ${plan.title}\n\n${plan.owner}`, plan.rules && `# Rules for this work\n\n${plan.rules}`, `# Your step: ${step.name}\n\nFolder: ${repo}\nFiles: ${step.files.join(", ")}\n\n${step.task}`, rows.length && `# It is accepted when\n\n${rows.map((row) => rowText(row, folder)).join("\n")}`, others.length && `# Not in your step\n\n${others.join("\n")}`, code.length && `# The code now\n\n${code.join("\n\n")}`])
}

/**
 * The text for the sessions after the build. `part` is what they do: "Look", "Look again" or "Read the change". Only the last one gets the
 * change: it is long, and each message of a session costs its whole text again.
 */
export function checkerText(part, plan, rows, { folder, repo, rules, agents, diff = "", ...places }) {
    const parts = sections(rules, "## ")
    const names = { Look: ["The app", "Look", "The report"], "Look again": ["The app", "Look again"], "Read the change": ["Read the change"] }[part]
    const text = [rules.split("\n## ")[0].trim(), ...names.map((name) => `## ${name}\n\n${parts[name]}`)].join("\n\n")
    const filled = Object.entries({ ...places, repo }).reduce((all, [name, value]) => all.replaceAll(`{${name}}`, value), text)
    return join2([filled, `# The project\n\n${projectRules(agents)}`, `# What the owner wants: ${plan.title}\n\n${plan.owner}`, plan.rules && `# Rules for this work\n\n${plan.rules}`, rows.length && `# ${part === "Look" ? "Go through each of these" : "What was accepted"}\n\n${rows.map((row) => rowText(row, folder)).join("\n")}`, diff && `# The change\n\n\`\`\`diff\n${diff}\n\`\`\``])
}

/** The part of a pull request about one plan. A later plan on the same branch gets its own part, so one branch is one pull request. */
export function putPart(body, title, text) {
    const [start, end] = [`<!-- plan: ${title} -->`, `<!-- end of ${title} -->`]
    const part = `${start}\n${text.trim()}\n${end}`
    const [from, to] = [body.indexOf(start), body.indexOf(end)]
    if (from >= 0 && to > from) return body.slice(0, from) + part + body.slice(to + end.length)
    return `${body.trim()}\n\n${part}\n`.trimStart()
}

/** The lines of a report for a reader who has neither the plan nor the pictures. */
export const forReader = (report) =>
    report
        .split("\n")
        .filter((line) => /^- (fixed|open|choose|differs|not checked):/.test(line))
        .map((line) => line.replace(/\s*\([^()]*\.png[^()]*\)/g, "").replace(/^(- [a-z ]+: )(?:[A-Z]\d+(?:, | and )?)+[:.]\s*/, "$1"))

/** The checker's report has one table with a line for each row of the plan, then the mistakes. */
export function parseReport(text) {
    const rows = tableRows(text).map(([id, result, picture, note]) => ({ id, result: (result || "").toLowerCase(), picture: (picture || "").replace(/`/g, ""), note: note || "" }))
    const open = [...text.matchAll(/^- open:\s*(.+(?:\n {2,}.+)*)/gim)].map((match) => match[1].trim())
    const fixed = [...text.matchAll(/^- fixed:\s*(.+(?:\n {2,}.+)*)/gim)].map((match) => match[1].trim())
    return { rows, open, fixed, text }
}

export function reportProblems(report, rows, out) {
    const problems = []
    for (const { id } of rows) {
        const row = report.rows.find((found) => found.id === id)
        if (!row) problems.push(`${id} is not in the table`)
        else if (!RESULTS.includes(row.result)) problems.push(`${id}: the result is one of ${RESULTS.join(", ")}`)
        else if (row.result === "not checked" && row.note.length < 10) problems.push(`${id}: say why it was not checked`)
        else if (row.result !== "not checked" && !(row.picture && existsSync(join(out, row.picture)))) problems.push(`${id}: there is no picture "${row.picture}"`)
    }
    if (report.rows.some((row) => row.result === "open") && !report.open.length) problems.push('a row is open, but there is no "- open: ..." line that says what is wrong')
    if (report.rows.some((row) => row.result === "choose") && !/^- choose:/im.test(report.text)) problems.push('a row is "choose", but there is no "- choose: ..." line with the choices')
    return problems
}

function sections(text, mark) {
    const found = {}
    let name = ""
    let fence = false
    for (const line of text.split("\n")) {
        if (line.startsWith("```")) fence = !fence
        if (!fence && line.startsWith(mark)) found[(name = line.slice(mark.length).trim())] = ""
        else if (name) found[name] += line + "\n"
    }
    return Object.fromEntries(Object.entries(found).map(([key, body]) => [key, body.trim()]))
}

function tableRows(text) {
    const rows = text.split("\n").filter((line) => line.trim().startsWith("|"))
    const cells = rows.map((line) =>
        line
            .trim()
            .replace(/^\||\|$/g, "")
            .split(/(?<!\\)\|/)
            .map((cell) => cell.trim().replace(/\\\|/g, "|"))
    )
    return cells.filter((row) => /^[A-Z]+\d+$/.test(row[0]))
}

const list = (text = "") => (text.includes("`") ? [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]) : text.split(",").map((part) => part.trim())).filter(Boolean)
const unquote = (text) => text.trim().replace(/^(["'`])(.*)\1$/, "$2")
const join2 = (parts) => parts.filter(Boolean).join("\n\n") + "\n"

/** The plan with a green check at each finished step, at the top, for the owner. */
export function withProgress(text, finished) {
    const { steps } = parsePlan(text)
    const isDone = (step) => Boolean(step.done || finished.includes(step.number))
    const lines = steps.map((step) => `- ${isDone(step) ? "✅" : "⬜"} ${step.number}. ${step.name}`)
    const part = `## Progress\n\n**${steps.filter(isDone).length} of ${steps.length} steps are done.** ✅ is built and passed the quick tests. You confirm how it looks in the demo.\n\n${lines.join("\n")}\n\n`

    const rest = text.replace(/^## Progress\n[\s\S]*?(?=^## )/m, "")
    return rest.replace(/^## /m, () => `${part}## `)
}

export function markProgress(folder, finished) {
    const path = join(folder, "plan.md")
    if (!existsSync(path)) return
    const text = readFileSync(path, "utf8")
    const marked = withProgress(text, finished)
    if (marked === text) return
    // never half a file: the build and Obsidian read it at any time
    writeFileSync(`${path}.tmp`, marked)
    renameSync(`${path}.tmp`, path)
}

/** The open pull request that a new build must go into: there is only one at a time. Nothing when this branch is in it already. */
export function pullToJoin(open, branch) {
    return open.some((pull) => pull.headRefName === branch) ? null : open[0] || null
}

/** Why the pull request cannot be made yet, or "". Each one raises the version, and says what is new in it. */
export function versionProblem(version, main, changelog) {
    const how = "Then commit, and start the same command again."
    if (!isNormalVersion(version) || !isNewer(version, main)) return `The version in package.json is ${version}, and it must be higher than ${main}, the one in main. Raise it in package.json and package-lock.json (small things — fixes and small features: the last number; big new things: the middle one), and write its lines in docs/CHANGELOG.md. ${how}`
    if (!hasNotes(changelog, version)) return `docs/CHANGELOG.md has no lines for ${version}. Add "## ${version}" with lines that start with "- ". ${how}`
    return ""
}
