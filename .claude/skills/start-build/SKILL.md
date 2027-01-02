---
name: start-build
description: Build what the owner has decided and recorded in the Unfinished list. Only the owner starts it, by typing /start-build.
argument-hint: "[item to build, empty for everything that is ready]"
disable-model-invocation: true
---

# Build what was decided

The owner decides first (questions, sketches, a yes) and then runs this. Running it is the go-ahead to build.
Item named by the owner, if any: $ARGUMENTS

A script does the build, not you: one small session per step, unit tests, types and lint after each step, then one session
that reads the change once and one that repairs what it found. Do not read code, do not start subagents, do not watch it.

**First go to the feature branch, before anything else.** The owner: "we shold be on the feature branch", "it should be this way forever".
Find the `branch` in the plan. If it has a worktree (`git worktree list`), move this session there with `EnterWorktree`, read
`.claude/skills/start-build/SKILL.md` again from there, and follow that one: `main` can have older instructions. A `cd` is not enough: the app
then still shows `main` under the message box. If `EnterWorktree` is refused because an older, idle session holds the folder, use the app's
`change_directory` and end the turn: the session moves then. A new branch: enter its
worktree as soon as the script has made it. Never work from `main`. When the owner says stop or change it, do it at once, not after the step.

**No long tests in the app.** The owner said: "i dont want this. just a few unit tests is ok. and we jus demo it to confirm". The demo is the
test. `--look` adds the old test in the real app (about 40 minutes for 45 rows): only when the owner asks for it.

**One build is one branch and one pull request**, however big it is and whatever happens on the way:

- **Only one pull request is open at a time.** The owner: "i want that you create just one PR whenvere we do a build". Is one open, also from
  another session or for other work: its branch goes in the plan, and the build goes into it. The script refuses a new branch then.
- **Every pull request raises the version** in `package.json` and `package-lock.json` (small things — fixes and small features: the last
  number; big new things: the middle one) and writes its
  lines under `## <version>` in `docs/CHANGELOG.md`: plain words, each line starts with `- `. A release takes both from there. Put it in
  the last step of the plan. The script makes no pull request without it.
- Big work is one plan with more steps, never a second plan for the second half.
- Several items at once: give their plans the same `branch`. The script goes on in the same folder and adds each to the same pull request.
- It needs work that still waits for the owner's test: use that branch, so it comes in that pull request. Never one on top of another.
- What must be repaired for the build, also in these scripts, goes in it too. The only exception is an urgent bug in the app (section 3).

## 1. Find the work

- In the `## Unfinished` list (`AGENTS.md` says where) take the items marked **Ready to build**, or only the one the owner named. Never
  something that is still discussed, or that another session builds. Nothing is ready: say what is open for each item, and stop.
- Each item has a folder in the vault with `plan.md` and its accepted sketches. No plan: write it now, with `plan-template.md`. A decision is
  missing: ask everything at once, before starting. Never guess what the owner wants.
- Work that began on a branch in another way: write its plan with that branch, and give each finished step `- done: <commit>`. Commit
  what is in its worktree first. The script goes on in that worktree.
- A fix of a few lines needs none of this: do it here, and run the checks.
- This conversation is long (over about 100,000 tokens) and there is `start_session`: start one small session for the rest (Sonnet, low),
  with the folder of the plan and "follow `.claude/skills/start-build/SKILL.md` from section 2".

## 2. Start it

```bash
node .claude/skills/start-build/build.mjs <folder> --check
node .claude/skills/start-build/build.mjs <folder>
```

The first names the gaps in the plan: fill them. Run the second in the background, one item at a time. Mark the item **Building**, with
the branch and the folder. Tell the owner in a few lines what is being built, with which models, and end your turn. You are called
when it ends. `--status` tells how far it is, `--stop` stops it, and the same command goes on where it stopped.

| It ends with | What to do |
| --- | --- |
| 0 finished | Section 4 |
| 2 question | Ask the owner in their words. Then the same command with `--answer "..."`. Add the decision to the plan |
| 3 checks failed | Read what it printed, repair that one thing in the build's folder, commit, start it again |
| 4 blocked | Read why. Repair the cause, start it again |
| 5 gaps in the plan | Fill them, start it again |

## 3. Changes while it is being built

Sort what the owner says, and tell them in one line what you did with it:

- **A change to what is being built:** change the plan. The script reads it again before each step; what is built already becomes a new
  step with its own rows. If it changes the look a lot, sketch it first while the rest goes on.
- **A bug in the new work:** a new step too. It is fixed before the result is shown.
- **Something new:** not in this build. Decide and sketch it meanwhile. It waits for the next `/start-build`.
- **"Stop":** `--stop`, commit what is finished on its branch, and note where it stands.
- **An urgent bug in the app** (it would hurt a service): first, on its own branch and pull request.

## 4. Show the result

- Read `<folder>/build/report.md`. Ask the owner what is under `choose`; the answer is a new step.
- A pull request with more than one plan: give it a title that says all of it.
- Say in plain words what was built, that nobody has looked at it in the app yet, the pull request, and the models and the cost that the script printed.
- Then the demo: open the app from the branch, with a copy of the data, next to their own app, and go through it with the owner. What they
  find is a new step in the same plan and pull request. Merge only when they have tested it and say "merge". "Update my app" is not a
  yes to merge: ask.
- Add the accepted sketches to `docs/sketches/` in the same pull request, and mark the item **Waiting for the owner**, with the link.
- After the merge, remove the item from the list and the worktree. A bug found later is fixed right away in its own small pull request,
  without a sketch.
