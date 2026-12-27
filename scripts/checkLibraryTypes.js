// "svelte-check" only looks at .svelte files. This checks the types of the .ts files that work with songs and presentations,
// and finds names that are not imported anywhere in the frontend. The other old errors from FreeShow are left out.

const { spawnSync } = require("child_process")

const CHECKED = /^src\/(types\/ShowKind\.ts|frontend\/components\/(library|service|lyricsSearch|drawer\/alsoFound)\b)/
const MISSING_NAME = /error TS(2304|2552):/

const tsc = require.resolve("typescript/bin/tsc")
const result = spawnSync(process.execPath, [tsc, "--noEmit", "-p", "config/typescript/tsconfig.svelte.json"], { encoding: "utf8" })
const errors = result.stdout.split("\n").filter((line) => line.includes("error TS"))
if (result.error || (result.status !== 0 && !errors.length)) {
    console.error(result.error || result.stdout + result.stderr)
    process.exit(1)
}

const found = errors.filter((line) => !/\.test\.ts\(/.test(line) && (CHECKED.test(line) || MISSING_NAME.test(line)))
found.forEach((line) => console.error(line))
console.info(found.length ? `${found.length} type errors` : "Types of songs and presentations are fine")
process.exit(found.length ? 1 : 0)
