// The versions of the app and what is new in each one: docs/CHANGELOG.md has a "## 1.7.0" title and lines that start with "- ".
//   node scripts/changelog.mjs   what is new in the version of package.json since the release before it

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

/** "1.7.0" is newer than "1.7.0-beta.2", and that one is newer than "1.6.9". */
export function isNewer(version, other) {
    const [a, b] = [version, other].map((text) => {
        const [numbers, beta] = text.replace(/^v/, "").split("-beta.")
        return [...numbers.split(".").map(Number), beta === undefined ? Infinity : Number(beta)]
    })
    const i = a.findIndex((number, index) => number !== b[index])
    return i >= 0 && a[i] > b[i]
}

/** "1.7.0": no test versions. */
export const isNormalVersion = (version) => /^\d+\.\d+\.\d+$/.test(version)

function readVersions(text) {
    const versions = []
    let open = null
    for (const line of text.split(/\r?\n/)) {
        if (line.startsWith("## ")) {
            const version = line.match(/^## v?(\d+\.\d+\.\d+(-beta\.\d+)?)\s*$/)?.[1]
            open = version ? { version, lines: [] } : null
            if (open) versions.push(open)
        } else if (open && line.startsWith("- ")) open.lines.push(line.trimEnd())
    }
    return versions
}

/** The lines of all versions above `last` up to `version`, without the titles. */
export function notesSince(text, last, version) {
    return readVersions(text)
        .filter((found) => isNewer(found.version, last) && !isNewer(found.version, version))
        .flatMap((found) => found.lines)
        .join("\n")
}

export const hasNotes = (text, version) => readVersions(text).some((found) => found.version === version && found.lines.length)

/** Why `version` cannot be released after the tag `last`, or "". */
export function releaseProblem(version, last, tagExists, text) {
    if (!isNormalVersion(version)) return `package.json says ${version}. A release needs three numbers, such as 1.7.0.`
    if (tagExists || !isNewer(version, last)) return `${version} is released already. Merge a pull request with a higher version first.`
    if (!hasNotes(text, version)) return `docs/CHANGELOG.md has no lines for ${version}. Merge a pull request that writes them first.`
    return ""
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const repo = fileURLToPath(new URL("..", import.meta.url))
    const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
    const { version } = JSON.parse(read("package.json"))
    // the tag of this version is there already when GitHub makes the release
    const last = execFileSync("git", ["describe", "--tags", "--abbrev=0", "--match", "v[0-9]*", "--exclude", `v${version}`], { cwd: repo, encoding: "utf8" }).trim()
    console.log(notesSince(read("docs/CHANGELOG.md"), last, version))
}
