// A release: the tests run here first, and only when they pass the version gets its tag. The tag starts .github/workflows/release.yml.
//   npm run release:tag -- 1.7.0             tests, tag, push
//   npm run release:tag -- 1.7.0 --dry-run   the same without the tag
// The button on GitHub uses --on-github: the tag without the tests.

import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const repo = fileURLToPath(new URL("..", import.meta.url))
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
const version = (process.argv[2] || "").replace(/^v/, "")
const dryRun = process.argv.includes("--dry-run")
const onGithub = process.argv.includes("--on-github")

function stop(text) {
    console.error(text)
    process.exit(1)
}

/** "1.7.0" is newer than "1.7.0-beta.2", and that one is newer than "1.6.9". */
function isNewer(version, other) {
    const [a, b] = [version, other].map((text) => {
        const [numbers, beta] = text.replace(/^v/, "").split("-beta.")
        return [...numbers.split(".").map(Number), beta === undefined ? Infinity : Number(beta)]
    })
    const i = a.findIndex((number, index) => number !== b[index])
    return i >= 0 && a[i] > b[i]
}

if (!/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(version)) stop("Say which version: npm run release:tag -- 1.7.0 (or 1.7.0-beta.1)")
const tag = `v${version}`

git("fetch", "-q", "origin", "main")
if (git("status", "--porcelain")) stop("There are changes that are not committed. A release is made from what is in main.")
if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) stop("This folder is not at the newest main. Merge first, then: git switch main && git pull")
if (git("ls-remote", "--tags", "origin", `refs/tags/${tag}`)) stop(`${tag} exists already.`)

// the app updates itself only to a higher number
const last = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*")
if (!isNewer(version, last)) stop(`${version} must be higher than the last version, ${last}.`)

if (!onGithub) {
    console.log(`Testing what is new since ${last}...`)
    const { status } = spawnSync(process.execPath, [".claude/skills/start-build/check.mjs", "--base", last], { cwd: repo, stdio: "inherit" })
    if (status) stop("The tests did not pass, so there is no tag and no release.")
}
if (dryRun) {
    console.log(`The tests passed. Without --dry-run, ${tag} would be made now.`)
    process.exit(0)
}

// the job was turned off on GitHub while it still ran at each commit. gh needs the name: without it, it takes the project of the fork
if (!onGithub) {
    const project = git("remote", "get-url", "origin").replace(/^.*[:/]([^/]+\/[^/]+?)(\.git)?\/?$/, "$1")
    execFileSync("gh", ["api", "-X", "PUT", `repos/${project}/actions/workflows/release.yml/enable`], { stdio: "inherit" })
}

git("tag", "-a", tag, "-m", `CJCRSG Presenter ${version}`)
git("push", "-q", "origin", `refs/tags/${tag}`)
console.log(`${tag} is made. GitHub builds the installers now, as a draft: look at them and press "Publish release" there.`)
