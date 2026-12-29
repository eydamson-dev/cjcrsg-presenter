import { chmodSync } from "fs"
import { safeStorage } from "electron"
import type { AIProviderId } from "../../../types/ai/Ai"
import { _store, getStoreValue, setStoreValue } from "../../data/store"
import { getLLMProvider } from "../llm/llmProviders"

// plain text is the form of older versions, and of computers without a key store
// "address" is for "another AI": its key is only ever sent there
type SavedKey = string | { encrypted?: string; key?: string; address?: string }

function canEncrypt() {
    try {
        if (!safeStorage.isEncryptionAvailable()) return false
        // on Linux without a keyring "encrypted" means a password that everyone knows
        return process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text"
    } catch {
        return false
    }
}

function getSecrets() {
    return getStoreValue({ file: "ACCESS", key: "secrets" }) || {}
}

function writeKey(providerId: AIProviderId, key: string, address?: string) {
    const secrets = getSecrets()
    const aiProviders: { [key: string]: SavedKey } = { ...(secrets.aiProviders || {}) }

    if (key) {
        const value = canEncrypt() ? { encrypted: safeStorage.encryptString(key).toString("base64") } : null
        if (address) aiProviders[providerId] = { ...(value || { key }), address }
        else aiProviders[providerId] = value || key
    } else delete aiProviders[providerId]

    setStoreValue({ file: "ACCESS", key: "secrets", value: { ...secrets, aiProviders } })

    const path = _store.ACCESS?.path
    if (!path || process.platform === "win32") return
    try {
        chmodSync(path, 0o600)
    } catch (err) {
        console.warn("Could not protect the access file:", err)
    }
}

function readKey(saved: SavedKey): string {
    if (typeof saved === "string") return saved
    if (!saved.encrypted) return saved.key || ""
    try {
        return safeStorage.decryptString(Buffer.from(saved.encrypted, "base64"))
    } catch {
        return ""
    }
}

/** empty when there is none, it can not be read, or it belongs to another address */
export function getAiKey(providerId: AIProviderId, address?: string): string {
    const saved: SavedKey | undefined = getSecrets().aiProviders?.[providerId]
    if (!saved) return ""

    const savedAddress = typeof saved === "string" ? undefined : saved.address
    if (providerId === "custom" && (!address || savedAddress !== address)) return ""

    const key = readKey(saved)

    // a key from before keys were encrypted
    const plain = typeof saved === "string" || !saved.encrypted
    if (key && plain && canEncrypt()) writeKey(providerId, key, savedAddress)

    return key
}

export function hasAiKey(providerId: AIProviderId): boolean {
    const saved: SavedKey | undefined = getSecrets().aiProviders?.[providerId]
    return !!saved && !!readKey(saved)
}

/** an empty key removes the saved one */
export function saveAiKey(providerId: AIProviderId, key: string, address?: string) {
    writeKey(providerId, key, address)
}

export function hideKey(text: string | undefined, key: string) {
    if (!text || !key) return text
    return text.split(key).join("***")
}

export async function setAiKey(data: { providerId: AIProviderId; key: string }) {
    const key = data.key.trim()
    // test key before saving it
    const result = await getLLMProvider(data.providerId).testConnection(key, "")
    if ("error" in result) return false

    saveAiKey(data.providerId, key)
    return true
}
