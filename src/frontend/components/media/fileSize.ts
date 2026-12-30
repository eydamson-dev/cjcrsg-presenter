import type { Resolution } from "../../../types/Settings"
import { encodeFilePath } from "../helpers/media"

const sizes = new Map<string, Promise<Resolution | null>>()

/** How large a picture or video is. Null if it can't be read. */
export function getFileSize(path: string, isVideo: boolean): Promise<Resolution | null> {
    const known = sizes.get(path)
    if (known) return known

    const size = new Promise<Resolution | null>((resolve) => {
        const done = (width: number, height: number) => {
            // the file might be there the next time
            if (!width || !height) sizes.delete(path)
            resolve(width && height ? { width, height } : null)
        }

        const elem = isVideo ? document.createElement("video") : new Image()
        elem.onerror = () => done(0, 0)
        if (elem instanceof HTMLVideoElement) {
            elem.preload = "metadata"
            elem.onloadedmetadata = () => {
                done(elem.videoWidth, elem.videoHeight)
                elem.onerror = null
                elem.removeAttribute("src")
                elem.load()
            }
        } else elem.onload = () => done(elem.naturalWidth, elem.naturalHeight)
        elem.src = encodeFilePath(path)
    })
    sizes.set(path, size)
    return size
}
