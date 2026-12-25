import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import { ToMain } from "../../../types/IPC/ToMain"
import { addToProject } from "../../converters/project"
import { destroyMain, receiveToMain, sendMain } from "../../IPC/main"
import { translateText } from "../../utils/language"
import { audioExtensions, mediaExtensions } from "../../values/extensions"
import { addDrawerFolder } from "../helpers/dropActions"
import { makeRoomForItem } from "./drawerSpace"

let listenerId = ""
let folderListenerId = ""

/** Choose pictures, videos or sound on this computer, and add them to the end of the open service. */
export function addFilesToService() {
    // the previous window could be closed without choosing anything
    if (listenerId) destroyMain(listenerId)

    const id = `service_${uid(5)}`
    listenerId = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id !== id || !data.files?.length) return
        addToProject(null, data.files)
        makeRoomForItem()
    })

    sendMain(Main.OPEN_FILE, { channel: "SERVICE", id, title: translateText("start.add_files"), filter: { name: "Media", extensions: [...mediaExtensions, ...audioExtensions] }, multiple: true })
}

/** Choose a folder, and show what is in it in the media or audio tab. */
export function addDrawerTabFolder(tab: "media" | "audio") {
    if (folderListenerId) destroyMain(folderListenerId)

    const channel = `drawer_${uid(5)}`
    folderListenerId = receiveToMain(ToMain.OPEN_FOLDER2, (data) => {
        if (data.channel === channel && data.path) addDrawerFolder(data, tab)
    })

    sendMain(Main.OPEN_FOLDER, { channel })
}
