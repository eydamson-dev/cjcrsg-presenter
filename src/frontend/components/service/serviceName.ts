const WEEK = 7

/** The name of the next Sunday that has no service yet, like "Sunday service, Dec 27". On a Sunday it starts with today. */
export function suggestServiceName(label: string, takenNames: string[], today: Date, locale?: string) {
    const date = new Date(today)
    date.setDate(date.getDate() + ((WEEK - date.getDay()) % WEEK))

    const taken = new Set(takenNames)
    let name = getName()
    while (taken.has(name)) {
        date.setDate(date.getDate() + WEEK)
        name = getName()
    }
    return name

    function getName() {
        return `${label}, ${formatDay(date, locale)}`
    }
}

/** "Dec 27" */
export function formatDay(date: Date, locale?: string) {
    const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }
    try {
        return date.toLocaleDateString(locale?.replace("_", "-") || undefined, options)
    } catch {
        return date.toLocaleDateString(undefined, options)
    }
}
