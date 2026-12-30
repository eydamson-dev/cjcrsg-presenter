import { uid } from "uid"
import { formatToFileName } from "../components/helpers/show"
import { activePopup, alertMessage, drawerTabsData, scriptures, scripturesCache } from "../stores"
import { translateText } from "../utils/language"
import { convertBebliaBible } from "./bebliaBible"
import { convertOpenSongBible } from "./opensong"
import { convertOSISBible } from "./osisBible"
import { convertZefaniaBible } from "./zefaniaBible"

const bibleTypes = {
    freeshow: { name: "FreeShow", func: importFSB },
    zefania: { name: "Zefania", func: convertZefaniaBible },
    osis: { name: "OSIS", func: convertOSISBible },
    beblia: { name: "Beblia", func: convertBebliaBible },
    opensong: { name: "OpenSong", func: convertOpenSongBible }
}

// a file without a single book is not a Bible
export const hasBooks = (bible: any) => !!bible?.books?.length

export function importBibles(data: any[]) {
    alertMessage.set("popup.importing")
    activePopup.set("alert")

    // timeout to allow popup to display
    setTimeout(async () => {
        const added: string[] = []
        const failed: string[] = []

        for (const file of data) {
            let type = file.type
            if (type === "fsb" || !type) type = "freeshow"

            if (!bibleTypes[type]) {
                failed.push(type || file.name)
                continue
            }

            let names: string[] = []
            try {
                names = await bibleTypes[type].func([file])
            } catch (err) {
                console.error("Could not import the Bible:", file.name, err)
            }

            if (names.length) added.push(...names)
            else failed.push(file.name || type)
        }

        alertMessage.set(getImportMessage(added, failed))
        // a converter can have asked a question in another popup
        activePopup.set("alert")
    }, 200)
}

const escapeHtml = (text: string) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] || c)

function getImportMessage(added: string[], failed: string[]) {
    let message = added.map((name) => translateText("scripture.added", null, [escapeHtml(name)])).join("<br>")

    if (failed.length) {
        if (message) message += "<br><br>"

        message += translateText("✕ error.import")
        const counts: { [key: string]: number } = {}
        failed.forEach((name) => (counts[name] = (counts[name] || 0) + 1))
        Object.entries(counts).forEach(([name, count]) => {
            message += `<br>• ${escapeHtml(name)}`
            if (count > 1) message += ` <span style="opacity: 0.5;">(${count})</span>`
        })

        // add link to Bible Converter
        message += `<br><br>Try another version or use this link#bible-converter!`
    }

    // the alert only reads it as HTML with a tag in it, and else the escaped names would show as they are
    return `<span>${message}</span>`
}

export function importFSB(data: any[]) {
    const names: string[] = []
    data.forEach(({ content, name }) => {
        let bible: any = null
        try {
            bible = JSON.parse(content)
        } catch (err) {
            console.error(err)
        }

        if (!bible) return

        const id: string = bible[0] || uid()
        bible = bible[1] || bible
        if (!hasBooks(bible)) return

        scripturesCache.update((a) => {
            a[id] = bible
            return a
        })

        name = formatToFileName(bible.name || name)

        scriptures.update((a) => {
            a[id] = { name, id }
            return a
        })

        setActiveScripture(id)
        names.push(name)
    })
    return names
}

export function setActiveScripture(tabId: string) {
    drawerTabsData.update((a) => {
        a.scripture = { ...a.scripture, activeSubTab: tabId }
        return a
    })
}
