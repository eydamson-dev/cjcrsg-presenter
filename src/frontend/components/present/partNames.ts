/** Short names for the parts of a song: "Verse 1" is "V1", "Pre-Chorus" is "PC". Different names never get the same short name. */
export function getShortNames(names: string[]) {
    const shortNames: { [name: string]: string } = {}
    const usedBy: { [letters: string]: string } = {}

    names.forEach((name) => {
        if (!name || shortNames[name] !== undefined) return

        const words = name.split(/[\s\-_/]+/).filter(Boolean)
        const isNumber = (word: string) => /^\d/.test(word)
        const letterWords = words.filter((word) => !isNumber(word))
        const number = words.filter(isNumber).join("")
        const key = letterWords.join(" ").toLowerCase()

        // "Bridge" is "B", then "Break" is "Br"
        let letters = ""
        const longest = Array.from(letterWords[0] || "").length
        for (let length = 1; length <= Math.max(1, longest); length++) {
            letters = getLetters(letterWords, length)
            if (!letters || !usedBy[letters] || usedBy[letters] === key) break
        }
        if (letters && !usedBy[letters]) usedBy[letters] = key

        shortNames[name] = letters + number || name
    })

    return shortNames
}

function getLetters(words: string[], firstLength: number) {
    return words
        .map((word, i) => {
            const letters = Array.from(word)
            return letters[0].toUpperCase() + (i ? "" : letters.slice(1, firstLength).join("").toLowerCase())
        })
        .join("")
}
