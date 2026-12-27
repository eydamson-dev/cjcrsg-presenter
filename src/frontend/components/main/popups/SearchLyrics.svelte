<script context="module" lang="ts">
    import { activePopup, popupData } from "../../../stores"
    import type { FoundLyrics } from "../../lyricsSearch/lyricsSearch"

    /** "use" gets the lyrics that are picked; nothing happens when the window is closed. */
    export function openLyricsSearch(title: string, use: (found: FoundLyrics) => void) {
        popupData.set({ title, use })
        activePopup.set("search_lyrics")
    }
</script>

<script lang="ts">
    import LyricsSearch from "../../lyricsSearch/LyricsSearch.svelte"

    const { title = "", use } = $popupData
    popupData.set({})

    // the window is still there while it closes, so it could be pressed twice
    let used = false
    function picked(e: CustomEvent<FoundLyrics>) {
        if (used) return
        used = true

        activePopup.set(null)
        use?.(e.detail)
    }
</script>

<LyricsSearch {title} on:use={picked} />
