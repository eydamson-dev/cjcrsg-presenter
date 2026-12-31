import type { BibleBook } from "./openBible"

// the category of a book says which testament it is in
const NEW_TESTAMENT = ["gospels", "letters", "prophecy"]

/** The books under their testament headings. A Bible that does not know the testaments has one group without a heading. */
export function getTestaments(books: BibleBook[]) {
    const all = books.map((book, index) => ({ book, index }))
    if (!books.some((a) => a.category)) return all.length ? [{ title: "", books: all }] : []

    const found = books.findIndex((a) => NEW_TESTAMENT.includes(a.category))
    const start = found < 0 ? books.length : found
    return [
        { title: "bible.old_testament", books: all.slice(0, start) },
        { title: "bible.new_testament", books: all.slice(start) }
    ].filter((a) => a.books.length)
}
