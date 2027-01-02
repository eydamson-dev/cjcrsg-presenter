// node --test .claude/skills/start-build/start-build.test.mjs
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { notesSince, releaseProblem } from "../../../scripts/changelog.mjs"
import { missingWords, newProblems, readPrettier, readSvelteCheck, readTypes, readVitest, run } from "./check.mjs"
import { builderText, checkerText, findPart, findWorktree, forReader, newestCopy, parsePlan, parseReport, planProblems, pullToJoin, putPart, readCode, reportProblems, versionProblem, withProgress } from "./plan.mjs"

const PLAN = `---
title: A window
branch: feat/a-window
---

## Owner

"make it simple"

## Rules

Keep the old one.

## Acceptance

| Row | What was accepted | Sketch | How to see it in the app |
| --- | --- | --- | --- |
| A1 | It opens | 1.png | Press "New \\| Open" |
| A2 | It closes | - | Press X |

## Steps

### 1. The window

- model: sonnet
- effort: medium
- covers: A1, A2
- files: \`a.ts\`, \`b.svelte\`
- code: \`a.ts#second\`
- commit: "feat: a window"

Make the window, with a title and a button.

\`\`\`
### not a step
\`\`\`

**Tests:** that it opens.
`

const CODE = `import x from "x"

export const first = 1

export function second(
    a: string
): string {
    if (a) {
        return "1"
    }
    return "2"
}

export type Names = "a" | "b"

class Thing {
    static load = async () => {
        return 1
    }
}
`

function makeRepo() {
    const folder = mkdtempSync(join(tmpdir(), "start-build-"))
    writeFileSync(join(folder, "a.ts"), CODE)
    writeFileSync(join(folder, "1.png"), "")
    return folder
}

test("a complete plan has no gaps", () => {
    const folder = makeRepo()
    const plan = parsePlan(PLAN)
    assert.equal(plan.branch, "feat/a-window")
    assert.equal(plan.rows[0].how, 'Press "New | Open"')
    assert.equal(plan.steps.length, 1)
    assert.deepEqual(plan.steps[0].files, ["a.ts", "b.svelte"])
    assert.equal(plan.steps[0].commit, "feat: a window")
    assert.match(plan.steps[0].task, /not a step[\s\S]*Tests/)
    assert.deepEqual(planProblems(plan, folder, folder), [])
})

test("each gap in a plan is named", () => {
    const folder = makeRepo()
    const gaps = (from, to) => planProblems(parsePlan(PLAN.replace(from, to)), folder, folder).join("\n")
    assert.match(gaps("covers: A1, A2", "covers: A1"), /A2: no step covers it/)
    assert.match(gaps("covers: A1, A2", "covers: A1, A2, A9"), /A9 is not in ## Acceptance/)
    assert.match(gaps("1.png", "2.png"), /no picture 2\.png/)
    assert.match(gaps("model: sonnet", "model: best"), /model is one of/)
    assert.match(gaps("a.ts#second", "a.ts#third"), /"a\.ts#third" is not in the file/)
    assert.match(gaps("branch: feat/a-window", "branch: main"), /branch/)
    assert.match(gaps('"make it simple"', "TODO"), /still open in the plan: TODO/)
    assert.match(gaps(/## Owner[\s\S]*?## Rules/, "## Rules"), /## Owner is empty/)
})

/** Runs the real script in a small repository, with a program that only plays `claude`. */
test("a step that deleted its own code goes on, after a question and after a stop", { timeout: 60000 }, () => {
    const home = mkdtempSync(join(tmpdir(), "start-build-home-"))
    const [repo, folder, bin] = ["repo", "plan", "bin"].map((name) => join(home, name))
    const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" }
    const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { env, encoding: "utf8" })
    for (const path of [repo, folder, bin, join(repo, "node_modules")]) mkdirSync(path, { recursive: true })
    writeFileSync(join(repo, "a.ts"), CODE)
    for (const [name, text] of Object.entries({ "AGENTS.md": "# Guide", "package-lock.json": "{}", ".gitignore": "node_modules\n.claude/worktrees\n" })) writeFileSync(join(repo, name), text)
    git("init", "-q", "-b", "main")
    git("add", ".")
    git("commit", "-qm", "first")
    writeFileSync(join(folder, "1.png"), "")
    writeFileSync(join(folder, "plan.md"), PLAN)

    const run = (reply, ...args) => {
        writeFileSync(join(bin, "claude"), `#!/bin/bash\nrm -f a.ts\nprintf '%s\\n' "$2" >> "${home}/asked"\n${reply}\n`, { mode: 0o755 })
        return spawnSync("node", [fileURLToPath(new URL("./build.mjs", import.meta.url)), folder, "--repo", repo, "--no-push", ...args], { env, encoding: "utf8" })
    }
    const says = (result) => `echo '${JSON.stringify({ session_id: "s1", subtype: "success", total_cost_usd: 0, result })}'`

    const stopped = run("exit 1") // deleted the file, and ended before it said anything
    assert.equal(stopped.status, 4, stopped.stdout + stopped.stderr)
    const prompt = readFileSync(join(folder, "build/step-1.md"), "utf8")
    assert.match(prompt, /export function second/)

    const asked = run(says("QUESTION\nBlue or red?"))
    assert.equal(asked.status, 2, asked.stdout + asked.stderr)
    const answered = run(says("QUESTION\nAnd how big?"), "--answer", "Blue")
    assert.equal(answered.status, 2, answered.stdout + answered.stderr)
    assert.match(answered.stdout, /And how big/)
    assert.match(readFileSync(join(home, "asked"), "utf8"), /stopped halfway[\s\S]*The owner's answer: Blue/)
    assert.equal(readFileSync(join(folder, "build/step-1.md"), "utf8"), prompt)
    rmSync(home, { recursive: true, force: true })
})

test("the code of a step that has begun is not looked up again", () => {
    const folder = makeRepo()
    const plan = parsePlan(PLAN)
    rmSync(join(folder, "a.ts"))
    assert.match(planProblems(plan, folder, folder).join(), /there is no a\.ts/)
    assert.deepEqual(planProblems(plan, folder, folder, ["1"]), [])
})

test("the template is read as a plan", () => {
    const plan = parsePlan(readFileSync(new URL("./plan-template.md", import.meta.url), "utf8"))
    assert.equal(plan.steps.length, 1)
    assert.equal(plan.rows.length, 2)
    assert.deepEqual(
        planProblems(plan, makeRepo(), null).filter((problem) => !/no picture/.test(problem)),
        []
    )
})

test("parts of a file are found", () => {
    const folder = makeRepo()
    assert.match(readCode(folder, "a.ts#second").text, /^export function second[\s\S]*return "2"\n}$/)
    assert.equal(readCode(folder, "a.ts#first").text, "export const first = 1")
    assert.equal(readCode(folder, "a.ts#Names").from, 14)
    assert.match(readCode(folder, "a.ts#load").text, /return 1\n    }$/)
    assert.equal(readCode(folder, "a.ts:1-3").text.split("\n").length, 3)
    assert.throws(() => readCode(folder, "b.ts"), /there is no b\.ts/)
    const svelte = '<script lang="ts">\n    let a\n</script>\n\n<p>a</p>\n\n<style>\n    p {}\n</style>'.split("\n")
    assert.deepEqual(findPart(svelte, "script"), [1, 3])
    assert.deepEqual(findPart(svelte, "markup"), [4, 6])
    assert.deepEqual(findPart(svelte, "style"), [7, 9])
})

test("a session gets its step, its rows and its code, and the rules without those about sessions", () => {
    const folder = makeRepo()
    const plan = parsePlan(PLAN)
    const agents = "# App\n\n## Words\n\nService\n\n## Sessions and unfinished work\n\nlong"
    const text = builderText(plan, plan.steps[0], { folder, repo: folder, rules: "RULES", agents })
    for (const part of ["RULES", "Service", "make it simple", "Make the window", "**A1**", "export function second", "Keep the old one"]) assert.ok(text.includes(part), part)
    assert.ok(!text.includes("long"))
})

test("a report counts only with every row and its picture", () => {
    const folder = makeRepo()
    const { rows } = parsePlan(PLAN)
    const report = parseReport("| Row | Result | Picture | Note |\n| --- | --- | --- | --- |\n| A1 | ok | 1.png | |\n| A2 | Open | `1.png` | no |\n\n- fixed: the title\n- open: X does nothing\n  in a.ts\n")
    assert.deepEqual(reportProblems(report, rows, folder), [])
    assert.deepEqual(report.open, ["X does nothing\n  in a.ts"])
    assert.deepEqual(report.fixed, ["the title"])
    const bad = (text) => reportProblems(parseReport(text), rows, folder).join("\n")
    assert.match(bad("| A1 | ok | 1.png | |"), /A2 is not in the table/)
    assert.match(bad("| A1 | ok | 3.png | |\n| A2 | fine | 1.png | |"), /no picture "3\.png"[\s\S]*A2: the result is one of/)
    assert.match(bad("| A1 | ok | 1.png | |\n| A2 | choose | 1.png | |"), /no "- choose/)
    assert.equal(bad("| A1 | ok | 1.png | |\n| A2 | choose | 1.png | |\n\n- choose: blue or red"), "")
    assert.match(bad("| A1 | not checked | | |\n| A2 | open | 1.png | |"), /say why[\s\S]*no "- open/)
})

test("only what is there more often than before is new", () => {
    assert.deepEqual(newProblems(["a", "a", "b"], ["a", "a", "a", "c"]), ["a", "c"])
    assert.deepEqual(newProblems(["a"], []), [])
})

test("the results of the checks are read without their line in the comparison", () => {
    const svelte = readSvelteCheck('179 START "/r"\n179 ERROR "src/A.svelte" 5:7 "Type \'a\'\\n  is wrong"\n179 WARNING "src/A.svelte" 1:1 "x"\n179 COMPLETED 2 FILES')
    assert.equal(svelte.length, 1)
    assert.equal(svelte[0].key, "src/A.svelte: Type 'a'") // the details move from one file to another
    assert.ok(!svelte[0].key.includes(":5") && svelte[0].text.startsWith("src/A.svelte:5"))
    assert.equal(readTypes("src/a.ts(3,1): error TS2304: Cannot find name 'b'.")[0].text, "src/a.ts:3 error TS2304: Cannot find name 'b'.")
    assert.deepEqual(readTypes("src/a.test.ts(3,1): error TS1378: No await here."), [])
    assert.deepEqual(
        readPrettier("src/a.ts\n[warn] x\nscripts/b.js\n").map((problem) => problem.key),
        ["src/a.ts", "scripts/b.js"]
    )
    const run = {
        numTotalTestSuites: 2,
        testResults: [
            {
                name: "/r/src/a.test.ts",
                status: "failed",
                assertionResults: [
                    { status: "failed", fullName: "adds", failureMessages: ["1 is not 2"] },
                    { status: "passed", fullName: "b" }
                ]
            },
            { name: "/r/src/b.test.ts", status: "failed", message: "no module", assertionResults: [] }
        ]
    }
    assert.deepEqual(
        readVitest("warning\n" + JSON.stringify(run), "/r").map((problem) => problem.key),
        ["src/a.test.ts: adds", "src/b.test.ts: does not run"]
    )
})

test("the folder of a branch is found", () => {
    const list = "worktree /r\nHEAD 1\nbranch refs/heads/main\n\nworktree /r/two\nHEAD 2\nbranch refs/heads/feat/a\nlocked\n\nworktree /r/three\nHEAD 3\ndetached"
    assert.equal(findWorktree(list, "feat/a"), "/r/two")
    assert.equal(findWorktree(list, "feat"), null)
})

test("the scripts that were changed last are used, and the own ones when they are as new", () => {
    const own = { repo: "/main", changed: 10 }
    assert.equal(newestCopy(own, [own, { repo: "/feature", changed: 20 }]).repo, "/feature")
    assert.equal(newestCopy(own, [{ repo: "/feature", changed: 5 }]), own)
    assert.equal(newestCopy(own, [{ repo: "/feature", changed: 10 }]), own)
})

test("a step that was built in another way needs only its rows and its commit", () => {
    const folder = makeRepo()
    const text = PLAN.replace("covers: A1, A2", "covers: A2").replace("### 1. The window", "### 1. The base\n\n- covers: A1\n- done: 2b77a9c0\n\n### 2. The window")
    const plan = parsePlan(text)
    assert.deepEqual(planProblems(plan, folder, folder), [])
    assert.match(builderText(plan, plan.steps[1], { folder, repo: folder, rules: "", agents: "" }), /The base \(built before, in 2b77a9c0\)/)
    assert.match(planProblems(parsePlan(text.replace("covers: A1\n", "covers: A7\n")), folder, folder).join(), /A7 is not in/)
})

test("only the session that reads the change gets it, and every place is filled in", () => {
    const plan = parsePlan(PLAN)
    const rules = readFileSync(new URL("./checker.md", import.meta.url), "utf8")
    const places = { folder: "/plan", out: "/out", repo: "/repo", rules, agents: "", app: "/app.mjs", report: "/out/report-1.md", review: "/out/review-1.md" }
    const look = checkerText("Look", plan, plan.rows, places)
    const again = checkerText("Look again", plan, plan.rows.slice(1), { ...places, mistakes: "- A2: X does nothing" })
    const read = checkerText("Read the change", plan, [], { ...places, diff: "+new" })

    for (const text of [look, again, read]) assert.doesNotMatch(text, /\{(app|out|repo|report|review|mistakes)\}|undefined/)
    assert.ok(look.includes("node /app.mjs run") && look.includes("**A1**") && look.includes("| Row | Result |") && !look.includes("## Look again"))
    assert.ok(again.includes("- A2: X does nothing") && !again.includes("**A1**") && !again.includes("## Look\n"))
    assert.ok(read.includes("+new") && !read.includes("node /app.mjs"))
})

test("a second plan on the same branch adds its part to the pull request", () => {
    const first = putPart("", "The page", "one")
    const both = putPart(first, "The chat", "two")
    const changed = putPart(both, "The page", "one, better")
    assert.ok(changed.indexOf("one, better") < changed.indexOf("two") && changed.match(/one/g).length === 1)
    assert.ok(putPart("Written by hand", "The page", "one").startsWith("Written by hand\n\n"))
})

test("the pull request names no rows and no pictures", () => {
    const report = "| A1 | fixed | a1.png | |\n\n- fixed: A1, A2: it was gray (a1.png). Now it is red.\n- open: A3: it stays\n- differs: lower than the sketch"
    assert.deepEqual(forReader(report), ["- fixed: it was gray. Now it is red.", "- open: it stays", "- differs: lower than the sketch"])
})

test("a word that is in no language file is found, in new lines only", () => {
    const diff = ['+    <T id={mode ? "actions.options" : "actions.close"} />', "+    translateText('actions.close', $dictionary)", '-    <T id="actions.gone" />', '+    { label: "context.star" }', '+    load("media.png")'].join("\n")
    assert.deepEqual(missingWords(diff, { actions: { close: "Close" }, context: {}, media: {} }), ["actions.options is not in public/lang/en.json", "context.star is not in public/lang/en.json"])
})

test("the plan shows a green check at each finished step, and stays the same plan", () => {
    const text = "---\ntitle: A\n---\n\n## Owner\n\nGoal\n\n## Steps\n\n### 1. One\n\n- model: haiku\n\nDo $& it\n\n### 2. Two\n\n- done: abc\n\n### 3. Three\n\nMore\n"
    const marked = withProgress(text, ["1"])
    assert.match(marked, /2 of 3 steps/)
    assert.match(marked, /- ✅ 1\. One\n- ✅ 2\. Two\n- ⬜ 3\. Three\n\n## Owner/)
    assert.deepEqual(parsePlan(marked), parsePlan(text))
    assert.equal(withProgress(marked, ["1"]), marked)
})

test("a new build goes into the pull request that is open", () => {
    const open = [{ number: 35, headRefName: "feat/all-bottom-tabs" }]
    assert.equal(pullToJoin(open, "feat/template-tools").number, 35)
    assert.equal(pullToJoin(open, "feat/all-bottom-tabs"), null)
    assert.equal(pullToJoin([], "feat/template-tools"), null)
})

const CHANGELOG = "## 1.7.1\r\n\r\n- A fix - with a hyphen\r\n\r\n## 1.7.0\n- New\nnot a line\n\n## 1.7.0-beta.2\n- Second beta\n\n## 1.7.0-beta.1\n- First beta\n"

test("the notes are the lines of all versions since the last release", () => {
    assert.equal(notesSince(CHANGELOG, "v1.7.0", "1.7.1"), "- A fix - with a hyphen")
    assert.equal(notesSince(CHANGELOG, "v1.7.0-beta.2", "1.7.0"), "- New")
    assert.equal(notesSince(CHANGELOG, "v1.7.0-beta.1", "1.7.1"), "- A fix - with a hyphen\n- New\n- Second beta")
    assert.equal(notesSince(CHANGELOG, "v1.7.1", "1.7.2"), "")
})

test("a version is released once, and only with its lines", () => {
    assert.equal(releaseProblem("1.7.0", "v1.7.0-beta.2", false, CHANGELOG), "")
    const released = "1.7.0 is released already. Merge a pull request with a higher version first."
    assert.equal(releaseProblem("1.7.0", "v1.7.0", false, CHANGELOG), released)
    assert.equal(releaseProblem("1.7.0", "v1.6.9", true, CHANGELOG), released)
    assert.match(releaseProblem("1.8.0", "v1.7.0", false, CHANGELOG), /no lines for 1\.8\.0/)
    assert.match(releaseProblem("1.8.0-beta.1", "v1.7.0", false, CHANGELOG), /three numbers/)
})

test("a pull request raises the version and says what is new", () => {
    assert.equal(versionProblem("1.7.1", "1.7.0", CHANGELOG), "")
    assert.equal(versionProblem("1.7.0", "1.6.9-beta.1", CHANGELOG), "")
    assert.match(versionProblem("1.7.1", "1.7.1", CHANGELOG), /must be higher than 1\.7\.1/)
    assert.match(versionProblem("1.8.0", "1.7.1", CHANGELOG), /no lines for 1\.8\.0/)
    assert.match(versionProblem("1.8.0", "1.7.1", ""), /no lines/)
})

test("a check that exits at once loses no output, also when it is read late", async () => {
    const script = 'for (let i = 0; i < 5000; i++) process.stdout.write("line " + i + "\\n"); process.stdout.write("COMPLETED"); process.exit(1)'
    const result = run(tmpdir(), process.execPath, ["-e", script])
    // as busy as when all checks run: nothing is read while the command writes and exits
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000)
    const { code, out } = await result
    assert.equal(code, 1)
    assert.ok(out.endsWith("line 4999\nCOMPLETED"))
})
