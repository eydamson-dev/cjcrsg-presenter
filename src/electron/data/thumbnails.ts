import type { NativeImage } from "electron"
import { app, BrowserWindow, nativeImage } from "electron"
import fs from "fs"
import path from "path"
import { loadWindowContent } from ".."
import { OUTPUT } from "../../types/Channels"
import { ToMain } from "../../types/IPC/ToMain"
import type { Output } from "../../types/Output"
import type { Resolution } from "../../types/Settings"
import { requestToMain, sendToMain } from "../IPC/main"
import { OutputHelper } from "../output/OutputHelper"
import { createFolder, deleteFile, doesPathExist, doesPathExistAsync, getDataFolderPath, getFileStatsAsync, makeDir, normalizeLocalPath, openInSystem, sanitizeFileName } from "../utils/files"
import { captureOptions } from "../utils/windowOptions"
import { imageExtensions, videoExtensions } from "./media"
import { appDataPath } from "./store"
import { WorkQueue } from "./workQueue"

export async function doesMediaExist(data: { path: string; creationTime?: number; noCache?: boolean }) {
    if (!(await doesPathExistAsync(data.path))) {
        deleteThumbnails(data.path)
        return { path: data.path, exists: false }
    }

    if (data.noCache) {
        return { path: data.path, exists: true }
    }

    // if it exists, get the creation date
    const stats = await getFileStatsAsync(data.path)
    const creationTime = Math.floor(stats?.ctimeMs || 0)
    if (data.creationTime && creationTime !== data.creationTime) {
        deleteThumbnails(data.path)
        return { path: data.path, exists: false }
    }

    return { path: data.path, exists: true, creationTime }
}

// delete thumbnail cache
const sizes = [900, 500, 250, 100]
function deleteThumbnails(filePath: string) {
    sizes.forEach((size) => {
        const outputPath = getThumbnailPath(filePath, size)
        if (doesPathExist(outputPath)) deleteFile(outputPath)
    })
}

// Each one loads the full picture or video in the main window, and some graphics cards only have room for a few:
// too many at once crashes the window.
const MAX_AT_ONCE = 2
const CAPTURE_TIMEOUT = 15000
const thumbnailQueue = new WorkQueue(MAX_AT_ONCE, CAPTURE_TIMEOUT)

export async function getThumbnail(data: { input: string; size: number }) {
    const inputStats = await getFileStatsAsync(data.input)
    if (!inputStats) return { ...data, output: "" }

    const size = data.size || 500
    const output = getThumbnailPath(data.input, size)
    const outputStats = await getFileStatsAsync(output)
    if (outputStats) {
        if (inputStats.mtimeMs <= outputStats.mtimeMs) return { ...data, output }
        // source file is newer than thumbnail, delete old thumbnail
        deleteFile(output)
    }

    const success = await generateThumbnail(data.input, output, size, true)
    return { ...data, output: success ? output : "" }
}

export function createThumbnail(filePath: string, size = 250) {
    if (!filePath) return ""

    const outputPath = getThumbnailPath(filePath, size)
    generateThumbnail(filePath, outputPath, size)

    return outputPath
}

async function generateThumbnail(input: string, output: string, size: number, first = false) {
    const extension = getExtension(input)
    if (![...imageExtensions, ...videoExtensions].includes(extension)) return false
    if (await doesPathExistAsync(output)) return true

    // captured with canvas in main window
    const id = `${input}-${size}`
    return thumbnailQueue.add(id, () => sendToMain(ToMain.CAPTURE_CANVAS, { input, output, size: { width: size }, extension, config: { seek: 0.5 }, id }), first)
}

let thumbnailFolderPath = ""
export function getThumbnailFolderPath() {
    if (thumbnailFolderPath) return thumbnailFolderPath

    // use app data path for cache, fallback to temp if appData is not available
    let folderPath: string
    try {
        folderPath = path.join(appDataPath, "media-cache")
        if (!doesPathExist(folderPath)) makeDir(folderPath)
    } catch (err) {
        // fallback to temp directory if app data path is not accessible
        // temp folder is periodically deleted on macOS
        folderPath = path.join(app.getPath("temp"), "cjcrsg-presenter-cache")
        if (!doesPathExist(folderPath)) makeDir(folderPath)
    }

    thumbnailFolderPath = folderPath
    return folderPath
}

function getThumbnailPath(filePath: string, size = 250) {
    const folderPath = thumbnailFolderPath || getThumbnailFolderPath()
    return path.join(folderPath, `${filePathHashCode(filePath)}-${size}.png`)
}

export function filePathHashCode(str: string) {
    let hash = 0

    for (let i = 0; i < str.length; i++) {
        const chr = str.charCodeAt(i)
        hash = (hash << 5) - hash + chr // bit shift
        hash |= 0 // convert to 32bit integer
    }

    if (hash < 0) return "i" + hash.toString().slice(1)
    return "a" + hash.toString()
}

export function saveImage(data: { id?: string; path?: string; base64?: string; buffer?: ArrayBuffer; filePath?: string[]; format?: "png" | "jpg"; openFolder?: boolean }) {
    const dataURL = data.base64
    const buffer = data.buffer
    let savePath = data.path || ""

    if (data.filePath?.length) {
        const fileName = data.filePath.pop()!
        const exportFolder = getDataFolderPath("exports")
        const folderPath = path.join(exportFolder, ...data.filePath)
        createFolder(folderPath)
        savePath = path.join(folderPath, fileName)

        if (data.openFolder) openInSystem(folderPath, true)
    }

    if ((!dataURL && !buffer) || !savePath) {
        if (data.id) thumbnailQueue.finish(data.id, false)
        return
    }

    const image = buffer ? nativeImage.createFromBuffer(Buffer.from(buffer)) : nativeImage.createFromDataURL(dataURL!)
    saveToDisk(savePath, image, data.format || "png", data.id)
}

/** The average color of an image. The app window is not allowed to read the pixels of local files. */
export function getImageColor(filePath: string) {
    const image = filePath.startsWith("data:") ? nativeImage.createFromDataURL(filePath) : nativeImage.createFromPath(normalizeLocalPath(filePath))
    if (image.isEmpty()) return null

    // the bitmap has 4 values for each pixel: blue, green, red and alpha
    const pixels = image.resize({ width: 16, height: 16, quality: "good" }).toBitmap()
    const average = (channel: number) => {
        let sum = 0
        for (let i = channel; i < pixels.length; i += 4) sum += pixels[i]
        return Math.round(sum / (pixels.length / 4))
    }

    return "#" + [average(2), average(1), average(0)].map((value) => value.toString(16).padStart(2, "0")).join("")
}

export async function pdfToImage({ filePath }: { filePath: string }) {
    // normalize filePath to handle special characters robustly
    filePath = path.normalize(filePath)
    const rawPdfName = path.basename(filePath, path.extname(filePath))
    const pdfName = sanitizeFileName(rawPdfName)
    const pdfImportPath = getDataFolderPath("imports", "PDF")
    let folderName = pdfName
    // add timestamp to folder name if it already exists because files with the same name might have different content
    if (fs.existsSync(path.join(pdfImportPath, folderName))) folderName = `${pdfName}_${Date.now()}`
    const pathName = createFolder(path.join(pdfImportPath, folderName))
    const renderPhasePercent = 80
    const savePhasePercent = 20

    const sendPdfImportProgress = (data: { progress: number; total?: number; status: "importing" | "complete" | "error"; message?: string }) => {
        sendToMain(ToMain.PDF_IMPORT_PROGRESS, {
            filePath,
            name: pdfName,
            progress: data.progress,
            total: data.total || 100,
            status: data.status,
            ...(data.message ? { message: data.message } : {})
        })
    }

    try {
        // Large PDFs can take significantly longer than the default 15s IPC timeout.
        const response: { pages?: string[] } | null = await requestToMain(ToMain.API, { action: "get_pdf_thumbnails", data: { path: filePath } }, undefined, 5 * 60 * 1000)
        const pdfImages = response?.pages

        if (!Array.isArray(pdfImages) || !pdfImages.length) {
            sendPdfImportProgress({ progress: 0, total: 1, status: "error", message: "PDF import failed (timeout or unsupported file)." })
            return
        }

        const images: string[] = []
        for (let i = 0; i < pdfImages.length; i++) {
            const base64 = pdfImages[i]
            const image = nativeImage.createFromDataURL(base64)
            const imagePath = path.join(pathName, `${i + 1}.jpg`)

            saveToDisk(imagePath, image, "jpg")
            images.push(imagePath)

            const saveProgress = renderPhasePercent + Math.round(((i + 1) / Math.max(1, pdfImages.length)) * savePhasePercent)
            sendPdfImportProgress({ progress: saveProgress, status: "importing" })
        }

        if (images.length) {
            sendToMain(ToMain.IMAGES_TO_SHOW, { images, name: pdfName })
            sendPdfImportProgress({ progress: 100, status: "complete" })
        }
    } catch (error: any) {
        sendPdfImportProgress({ progress: 0, total: 1, status: "error", message: `PDF import failed: ${error?.message || "Unknown error"}` })
    }

    // const loadingTask = getDocument(filePath)
    // const pdfDoc = await loadingTask.promise
    // const pageCount = pdfDoc.numPages

    // let images: string[] = []
    // for (let i = 0; i < pageCount; i++) {
    //     const pdfPage = await pdfDoc.getPage(i + 1)
    //     const operatorList = await pdfPage.getOperatorList()

    //     const imgIndex = operatorList.fnArray.indexOf(OPS.paintImageXObject)
    //     const imgArgs = operatorList.argsArray[imgIndex]
    //     const { data } = pdfPage.objs.get(imgArgs[0])

    //     const imagePath = path.join(pathName, `${i + 1}.jpg`)

    //     // let image = nativeImage.createFromDataURL(data)
    //     let image = nativeImage.createFromBuffer(data)
    //     saveToDisk(imagePath, image, false, "jpg")

    //     images.push(imagePath)
    // }

    // await loadingTask.destroy()

    // return images
}

// https://www.electronjs.org/docs/latest/api/native-image
// function captureImage(input: string, output: string, size: ResizeOptions) {
//     let outputImage = nativeImage.createFromPath(input)
//     outputImage = outputImage.resize(size)

//     saveToDisk(output, outputImage)
// }

function getExtension(filePath: string) {
    return path.extname(filePath).slice(1).toLowerCase()
}

/// // SAVE /////

const jpegQuality = 90 // 0-100
function saveToDisk(savePath: string, image: NativeImage, format: "png" | "jpg", id?: string) {
    let img
    if (format === "jpg") img = image.toJPEG(jpegQuality)
    else img = image.toPNG() // higher file size, but supports transparent images

    fs.writeFile(savePath, img, (err) => {
        if (id) thumbnailQueue.finish(id, !err)
    })
}

/// // CAPTURE SLIDE /////

export function captureSlide(data: { output: { [key: string]: Output }; resolution: Resolution }): Promise<{ base64: string } | null> {
    return new Promise((resolve) => {
        const outSlide = Object.values(data.output)[0].out?.slide
        const OUTPUT_ID = "capture" + String(outSlide?.id) + String(outSlide?.layout) + String(outSlide?.index)
        if (OutputHelper.getOutput(OUTPUT_ID)) return

        const window = new BrowserWindow({ ...captureOptions, width: data.resolution?.width, height: data.resolution?.height })
        loadWindowContent(window, "output")

        OutputHelper.setOutput(OUTPUT_ID, { window })

        window.on("ready-to-show", () => {
            // send correct output data after load
            setTimeout(() => {
                if (window.isDestroyed()) return resolve(null)

                window.webContents.send(OUTPUT, { channel: "OUTPUTS", data: data.output })
                window.webContents.setAudioMuted(true)

                // wait for content load
                setTimeout(async () => {
                    if (window.isDestroyed()) return resolve(null)

                    const page = await window.capturePage()
                    const base64 = page.toDataURL({ scaleFactor: 1 })
                    resolve({ base64 })

                    window.destroy()
                    OutputHelper.deleteOutput(OUTPUT_ID)
                }, 3000)
            }, 3000)
        })
    })
}
