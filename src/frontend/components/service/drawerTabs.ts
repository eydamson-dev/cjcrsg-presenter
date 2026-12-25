const USED_LESS = ["templates", "calendar", "functions"]

/** The tabs to show at the bottom. One that is used less is only shown while it's open, or with all of the others. */
export function getVisibleTabs<T extends { id: string }>(tabs: T[], activeTab: string, showAll: boolean): T[] {
    if (showAll) return tabs
    return tabs.filter(({ id }) => !USED_LESS.includes(id) || id === activeTab)
}
