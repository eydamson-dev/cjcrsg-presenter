// "innerText" and a selection give the letters as they are shown (e.g. in capitals), so typed text is read from the nodes

const ELEMENT_NODE = 1
const TEXT_NODE = 3
const FRAGMENT_NODE = 11

/** The typed text of a node, with a line break for each <br>. */
export function readText(node: Node | null | undefined): string {
    if (!node) return ""
    if (node.nodeName === "BR") return "\n"
    if (node.nodeType === TEXT_NODE) return node.textContent || ""
    if (node.nodeType !== ELEMENT_NODE && node.nodeType !== FRAGMENT_NODE) return ""

    return Array.from(node.childNodes).map(readText).join("")
}

/** The selected text with its typed letters, for what the app writes to the clipboard itself. */
export function readSelection(selection: Selection | null): string {
    const shown = selection?.toString() || ""
    if (!shown) return ""

    const range = selection!.getRangeAt(0)
    const container = range.commonAncestorContainer
    const element = container.nodeType === ELEMENT_NODE ? (container as Element) : container.parentElement
    // only text boxes show other letters than what is typed
    if (!element?.closest(".edit")) return shown

    const content = range.cloneContents()
    const parts = Array.from(content.childNodes)
    if (!parts.some((part) => (part as Element).classList?.contains("break"))) return readText(content)

    // an empty line has a <br>, which is not one more line
    return parts.map((line) => readText(line).replace(/\n$/, "")).join("\n")
}
