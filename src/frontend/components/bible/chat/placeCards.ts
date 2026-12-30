import { wait } from "../../../utils/common"
import { loadJsonBible } from "../../drawer/bible/scripture"
import { findPlaces, type FoundPlace, type SearchOptions } from "../bibleSearch"
import { fromReference, isSameVerse, type ScriptureReference, sortVerses, type VerseRef } from "../verseList"
import type { Place } from "./askBible"
import type { ChatMessage } from "./bibleChats"

export type PlaceCards = { found: FoundPlace[]; error: "" | "missing" | "failed" }

const LOAD_TIMEOUT = 20000

/** The places of an answer with the words of this Bible. It always ends, also when a Bible from the internet does not answer. */
export async function readCards(bibleId: string, places: Place[], options: Pick<SearchOptions, "names" | "divider">): Promise<PlaceCards> {
    const read = async (): Promise<PlaceCards> => {
        const bible = await loadJsonBible(bibleId)
        if (!bible?.data.books?.length) return { found: [], error: "missing" }
        return { found: await findPlaces(bible, places, options), error: "" }
    }
    const tooLong = wait(LOAD_TIMEOUT).then(() => {
        throw new Error("It took too long")
    })

    try {
        return await Promise.race([read(), tooLong])
    } catch (err) {
        console.error("Could not read the verses of the answer:", err)
        return { found: [], error: "failed" }
    }
}

/** The sentence of the app above the cards. Null for the one of the AI. */
export function getSentence({ text, kind, places }: Pick<ChatMessage, "text" | "kind" | "places">, count: number) {
    if (!count) return places?.length || !text ? "bible.no_verses_for_that" : null
    if (kind !== "notes") return null
    return count === 1 ? "bible.notes_found_one" : "bible.notes_found"
}

/** The note of the app on a card. Null for the one of the AI. */
export function getNote({ source, part }: Pick<Place, "source" | "part">) {
    if (source === "notes") return "bible.note_in_notes"
    if (source === "words") return "bible.note_words"
    if (source === "idea") return part ? "bible.note_idea" : "bible.note_idea_general"
    return null
}

/** If exactly these verses are selected. */
export function isSelection(refs: VerseRef[], reference: ScriptureReference | null | undefined) {
    const selected = fromReference(reference)
    const sorted = sortVerses(refs)
    return !!sorted.length && selected.length === sorted.length && sorted.every((ref, i) => isSameVerse(ref, selected[i]))
}
