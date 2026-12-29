// node --test .claude/skills/start-build/start-build.test.mjs
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { newProblems, readPrettier, readSvelteCheck, readTypes, readVitest } from "./check.mjs"
import { builderText, checkerText, findPart, findWorktree, parsePlan, parseReport, planProblems, readCode, reportProblems } from "./plan.mjs"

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
    const check = checkerText(plan, plan.rows, { folder, out: "/out", repo: folder, rules: "node {app} {out}", agents, app: "/app.mjs", diff: "+new" })
    assert.ok(check.includes("node /app.mjs /out") && check.includes("+new") && !check.includes("Make the window"))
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

test("a step that was built in another way needs only its rows and its commit", () => {
    const folder = makeRepo()
    const text = PLAN.replace("covers: A1, A2", "covers: A2").replace("### 1. The window", "### 1. The base\n\n- covers: A1\n- done: 2b77a9c0\n\n### 2. The window")
    const plan = parsePlan(text)
    assert.deepEqual(planProblems(plan, folder, folder), [])
    assert.match(builderText(plan, plan.steps[1], { folder, repo: folder, rules: "", agents: "" }), /The base \(built before, in 2b77a9c0\)/)
    assert.match(planProblems(parsePlan(text.replace("covers: A1\n", "covers: A7\n")), folder, folder).join(), /A7 is not in/)
})
