// not "key": Keynote files can't be played or chosen on Windows
export const powerPointExtensions = ["ppt", "pptx", "pptm"]

export function splitPowerPointFiles(paths: string[]) {
    const isPowerPoint = (path: string) => powerPointExtensions.includes(path.slice(path.lastIndexOf(".") + 1).toLowerCase())
    return { powerPoints: paths.filter(isPowerPoint), others: paths.filter((path) => !isPowerPoint(path)) }
}
