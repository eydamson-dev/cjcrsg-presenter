import { _electron as electron } from "playwright"
import { expect, test } from "@playwright/test"
import { writeFileSync } from "fs"
import { join } from "path"
import tmp from "tmp"

// APP_TEST_...: used to run it without a screen, which is slower
const timeoutMs = Number(process.env.APP_TEST_TIMEOUT) || 2_000
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test.beforeEach(async ({ context }) => {
    await context.route("https://api.github.com/repos/eydamson-dev/cjcrsg-presenter/releases", (route) => route.abort())
})

test("Launch electron app", async () => {
    const tmpSettingFolder = tmp.dirSync({ unsafeCleanup: true })
    const electronApp = await electron.launch({
        // --no-sandbox is required for Electron to launch reliably on Linux CI.
        args: [".", "--no-sandbox", ...(process.env.APP_TEST_ARGS?.split(" ") || [])],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: tmpSettingFolder.name }
    })

    // Mocking Electron open dialog
    const tmpDataFolder = tmp.dirSync({ unsafeCleanup: true })
    await electronApp.evaluate(async ({ dialog }, tmpDataFolderName) => {
        dialog.showOpenDialog = async (): Promise<any> => {
            return { canceled: false, filePaths: [tmpDataFolderName] }
        }
    }, tmpDataFolder.name)

    await electronApp.waitForEvent("window")

    // Seems like we need some delay for FreeShow to start up correctly,
    // before doing anything
    // TODO: would be great if we can identify the loading window and main window
    await delay(5_000)

    const appPath = await electronApp.evaluate(async ({ app }) => {
        // This runs in the main Electron process, parameter here is always
        // the result of the require('electron') in the main app script.
        return app.getAppPath()
    })
    console.log(appPath)

    // The app opens a small loading/splash window first, then the main window.
    // firstWindow() can return the splash, so explicitly pick the main window (it loads index.html).
    let window = electronApp.windows().find((w) => w.url().includes("index.html"))
    for (let i = 0; i < 20 && !window; i++) {
        await delay(500)
        window = electronApp.windows().find((w) => w.url().includes("index.html"))
    }
    if (!window) window = await electronApp.firstWindow()

    // never a real AI
    const { startPretendAi } = await import("./pretendAi.mjs")
    const pretendAi: any = await startPretendAi(0)

    // Direct Electron console to Node terminal.
    window.on("console", console.log)
    try {
        // Print the title.
        console.log(await window.title())

        // Capture a screenshot.
        // await window.screenshot({ path: "intro.png" })

        // Wait for the app UI to be interactive: either the first-run setup popup or the main top bar.
        await window
            .locator(".popup button.start, .top")
            .first()
            .waitFor({ timeout: 10 * timeoutMs })

        // First-run setup popup (Initialize.svelte) — only shown when the app isn't initialized yet.
        // It can be absent if a previous run already initialized the user data, so guard it.
        const setupStart = window.locator(".popup button.start")
        let didSetup = false
        if ((await setupStart.count()) > 0) {
            const setupPopup = window.locator(".popup")

            // Set language to English (it is the default, but select it explicitly so the English text selectors below stay stable)
            await setupPopup
                .locator(".dropdown-trigger")
                .first()
                .click({ timeout: 5 * timeoutMs })
            await setupPopup.locator("li[role=option]").filter({ hasText: "English" }).first().click({ timeout: timeoutMs })

            // Set the data location via the folder picker; this triggers the Electron open dialog, mocked above
            await setupPopup.locator(".button-trigger").first().click({ timeout: timeoutMs })

            // Finish setup ("Get started!")
            await setupStart.click({ timeout: timeoutMs })
            didSetup = true
        }

        // skip the onboarding guide (it opens right after a fresh setup; its overlay otherwise intercepts clicks)
        const skipGuide = window.locator("#guideButtons").getByText("Skip")
        if (didSetup) await skipGuide.waitFor({ timeout: 5 * timeoutMs })
        if ((await skipGuide.count()) > 0) await skipGuide.click({ timeout: timeoutMs })

        // Create a new service, then a new song in it
        await expect(window.locator("#serviceName")).toHaveValue(/^Sunday service, /, { timeout: timeoutMs })
        await window.locator("#serviceName").fill("Test Service", { timeout: timeoutMs })
        await window.getByText("Create service", { exact: true }).click({ timeout: timeoutMs })
        await expect(window.locator(".header .title, .header p").getByText("Test Service", { exact: true }).first()).toBeVisible({ timeout: timeoutMs })
        await window.getByText("New song", { exact: true }).first().click({ timeout: timeoutMs })

        // The lyrics editor opens on the main screen
        const lyricsBox = window.getByPlaceholder("Verse 1")
        await expect(lyricsBox).toBeFocused({ timeout: timeoutMs })
        await lyricsBox.fill(`Verse\ntest line 1\ntest line 2\n\nChorus\ntest line 3\ntest line 4`, { timeout: timeoutMs })

        // Name the song (leaving the lyrics box creates the slides)
        const nameInput = window.locator("#name")
        await nameInput.fill("New Test Song", { timeout: timeoutMs })
        await nameInput.press("Enter")

        // The words can be shown from the list on the right
        const liveRows = window.locator("[data-live-index]")
        await expect(liveRows).toHaveCount(2, { timeout: 5 * timeoutMs })
        await liveRows.first().click({ timeout: timeoutMs })
        await expect(liveRows.first()).toContainText("On screen", { timeout: timeoutMs })
        // only what is on the screen is marked
        await expect(liveRows.nth(1)).not.toContainText("Next", { timeout: timeoutMs })

        // Next shows the Chorus
        await window.getByText("Next ›").click({ timeout: timeoutMs })
        await expect(liveRows.nth(1)).toContainText("On screen", { timeout: timeoutMs })
        await expect(liveRows.nth(1)).toContainText("test line 3", { timeout: timeoutMs })

        // The words can have their own column, on the left of the outputs
        const outputsLeft = async () => (await window.locator("#previewArea").boundingBox())?.x || 0
        await window.locator("#switchLayout").click({ timeout: timeoutMs })
        await expect.poll(async () => ((await liveRows.first().boundingBox())?.x || 0) < (await outputsLeft()), { timeout: timeoutMs }).toBe(true)
        await window.locator("#switchLayout").click({ timeout: timeoutMs })
        await expect.poll(async () => ((await liveRows.first().boundingBox())?.x || 0) >= (await outputsLeft()), { timeout: timeoutMs }).toBe(true)

        // What is edited changes on the screen by itself
        await lyricsBox.fill((await lyricsBox.inputValue()).replace("test line 3", "changed line 3"), { timeout: timeoutMs })
        await expect(liveRows.nth(1)).toContainText("changed line 3", { timeout: 5 * timeoutMs })
        await expect(window.locator("#previewArea").getByText("changed line 3").first()).toBeAttached({ timeout: 5 * timeoutMs })

        // A tool opens in a small window, and changes the text on every slide of the song
        await window.locator(".songTools .toolButtons").getByText("Outline", { exact: true }).click({ timeout: timeoutMs })
        const widthInput = window.locator(".songTools .toolWindow input.edit").first()
        await widthInput.fill("7", { timeout: timeoutMs })
        await widthInput.press("Enter")
        await widthInput.press("Escape")
        await expect(window.locator(".songTools .toolWindow")).toBeHidden({ timeout: timeoutMs })
        const outlinedText = window.locator("#previewArea [style*='text-stroke-width:7px']")
        await expect(outlinedText.filter({ hasText: "changed line 3" }).first()).toBeAttached({ timeout: 5 * timeoutMs })
        await liveRows.first().click({ timeout: timeoutMs })
        await expect(outlinedText.filter({ hasText: "test line 1" }).first()).toBeAttached({ timeout: timeoutMs })

        // The groups can be opened from the menu
        await window.locator(".present [data-title='More options']").click({ timeout: timeoutMs })
        await window.getByText("Groups, metadata and media").click({ timeout: timeoutMs })
        await expect(window.locator("#group").getByText("Chorus").first()).toBeVisible({ timeout: timeoutMs })

        // The library is closed to leave room for the lyrics, until it's needed
        const drawer = window.locator(".drawer")
        await expect(drawer).toHaveCSS("height", "40px")
        await drawer.locator("button#songs").click({ timeout: timeoutMs })
        await expect(drawer.locator("button#closeDrawer")).toBeVisible({ timeout: timeoutMs })

        // The new song is under Songs, and not under Presentations
        const librarySong = drawer.locator(".item", { hasText: "New Test Song" })
        await expect(librarySong).toHaveCount(1, { timeout: timeoutMs })
        await drawer.locator("button#presentations").click({ timeout: timeoutMs })
        await expect(drawer.locator("button#presentations")).toHaveClass(/isActive/, { timeout: timeoutMs })
        await expect(librarySong).toHaveCount(0, { timeout: timeoutMs })
        await drawer.locator("button#songs").click({ timeout: timeoutMs })
        await expect(librarySong).toHaveCount(1, { timeout: timeoutMs })

        // All of the tabs are shown
        for (const id of ["templates", "calendar", "functions"]) await expect(drawer.locator(`button#${id}`)).toBeVisible({ timeout: timeoutMs })

        // The plus button in the library adds the song to the service again
        const serviceItems = window.locator("#projectArea").getByText("New Test Song")
        await expect(serviceItems).toHaveCount(1, { timeout: timeoutMs })
        await window.locator(".drawer .item", { hasText: "New Test Song" }).locator(".add button").click({ timeout: timeoutMs })
        await expect(serviceItems).toHaveCount(2, { timeout: timeoutMs })

        // A search without a match offers to make it, with that name
        const librarySearch = drawer.locator("input.drawer_search")
        await librarySearch.fill("qqzzxxjj", { timeout: timeoutMs })
        const newButtons = drawer.locator("#newItemButtons")
        await expect(newButtons.getByText("New song", { exact: true })).toBeVisible({ timeout: timeoutMs })
        await expect(newButtons.getByText("New presentation", { exact: true })).toHaveCount(0)
        await expect(drawer.getByText("Qqzzxxjj", { exact: true })).toBeVisible({ timeout: timeoutMs })
        await expect(window.locator("#newShowBtn")).toHaveCount(0)

        // It also shows what the other tabs have, and opens that tab with the same search
        await librarySearch.fill("clock", { timeout: timeoutMs })
        const alsoFound = drawer.locator(".alsoFound")
        await expect(alsoFound.locator(".item", { hasText: "Clock" }).first()).toBeVisible({ timeout: timeoutMs })
        await alsoFound.getByText("Open Overlays", { exact: true }).click({ timeout: timeoutMs })
        await expect(drawer.locator("button#overlays")).toHaveClass(/isActive/, { timeout: timeoutMs })
        await expect(librarySearch).toHaveValue("clock", { timeout: timeoutMs })
        await drawer.locator("button#songs").click({ timeout: timeoutMs })
        await expect(librarySearch).toHaveValue("", { timeout: timeoutMs })
        await librarySearch.fill("qqzzxxjj", { timeout: timeoutMs })
        await librarySearch.press("Escape")
        await expect(librarySearch).toHaveValue("", { timeout: timeoutMs })

        // The pick window closes with Done, and still with Escape
        const pickWindow = window.locator(".pickItems")
        const done = pickWindow.getByRole("button", { name: "Done", exact: true })
        await window.locator(".addButton").first().click({ timeout: timeoutMs })
        await window.locator(".addMenu").getByText("Song", { exact: true }).click({ timeout: timeoutMs })
        // taken out and marked again, so the service ends with the same songs
        const mark = pickWindow.locator(".row", { hasText: "New Test Song" }).locator(".mark")
        await mark.click({ timeout: timeoutMs })
        await expect(serviceItems).toHaveCount(1, { timeout: timeoutMs })
        await mark.click({ timeout: timeoutMs })
        await expect(serviceItems).toHaveCount(2, { timeout: timeoutMs })
        await done.click({ timeout: timeoutMs })
        await expect(pickWindow).toHaveCount(0, { timeout: timeoutMs })
        await window.locator(".addButton").first().click({ timeout: timeoutMs })
        await window.locator(".addMenu").getByText("Song", { exact: true }).click({ timeout: timeoutMs })
        await expect(done).toBeVisible({ timeout: timeoutMs })
        await window.keyboard.press("Escape")
        await expect(pickWindow).toHaveCount(0, { timeout: timeoutMs })

        // A presentation has its tools in tabs
        await window.locator(".addButton").first().click({ timeout: timeoutMs })
        await window.locator(".addMenu").getByText("Presentation", { exact: true }).click({ timeout: timeoutMs })
        // with none in the service, Done is still at the bottom, level with "New presentation"
        await expect(done).toBeVisible({ timeout: timeoutMs })
        await expect(pickWindow.locator(".line")).toHaveCount(0)
        const bottom = async (button: typeof done) => {
            const box = (await button.boundingBox())!
            return Math.round(box.y + box.height)
        }
        await expect.poll(async () => (await bottom(done)) - (await bottom(pickWindow.locator("button.new"))), { timeout: timeoutMs }).toBe(0)
        await pickWindow.getByText("New presentation").click({ timeout: timeoutMs })
        await expect(window.locator(".toolTabs [role=tab]")).toHaveText(["Text", "Item", "Slide", "Filters"], { timeout: timeoutMs })
        await serviceItems.first().click({ timeout: timeoutMs })
        await expect(window.locator(".songTools")).toBeVisible({ timeout: timeoutMs })

        // The Bible has a page of its own at the top, and no tab at the bottom
        await expect(drawer.locator("button#scripture")).toHaveCount(0)
        const biblePath = join(tmpDataFolder.name, "Test Bible.xml")
        const verses = ["For God so loved the world", "For God sent not his Son to condemn the world"].map((text, i) => `<VERS vnumber="${16 + i}">${text}</VERS>`)
        const story = Array.from({ length: 10 }, (_, i) => `<VERS vnumber="${i + 1}">Zacchaeus verse ${i + 1}</VERS>`)
        const book = (number: number, name: string, chapter: number, list: string[]) => `<BIBLEBOOK bnumber="${number}" bname="${name}"><CHAPTER cnumber="${chapter}">${list.join("")}</CHAPTER></BIBLEBOOK>`
        writeFileSync(biblePath, `<?xml version="1.0"?><XMLBIBLE biblename="Test Bible">${book(42, "Luke", 19, story)}${book(43, "John", 3, verses)}</XMLBIBLE>`)
        await electronApp.evaluate(async ({ dialog }, filePath) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [filePath] })
        }, biblePath)
        await window.locator(".top").getByText("Bible", { exact: true }).click({ timeout: timeoutMs })
        // the app comes with Bibles, so more are added from all of them
        await window.getByText("All Bibles", { exact: true }).click({ timeout: timeoutMs })
        await window.locator(".allBibles").getByText("Add a Bible", { exact: true }).click({ timeout: timeoutMs })
        await window.locator(".popup").getByText("Local", { exact: true }).click({ timeout: timeoutMs })
        await window.locator(".popup").getByText("Import local file", { exact: true }).click({ timeout: timeoutMs })
        const biblePage = window.locator(".page.scripture")
        await expect(window.locator(".panel").getByText(/For God so loved the world|Zacchaeus verse 1$/).first()).toBeVisible({ timeout: 5 * timeoutMs })
        if ((await window.locator(".popup").count()) > 0) await window.keyboard.press("Escape")
        await expect(window.locator(".popup")).toHaveCount(0, { timeout: timeoutMs })

        // A verse is found, shown and added to the service
        const bibleSearch = biblePage.locator(".field input")
        await bibleSearch.fill("john 3 16", { timeout: timeoutMs })
        await bibleSearch.press("Control+Enter")
        const liveVerse = window.locator(".panel .verse.isLive")
        await expect(liveVerse).toContainText("For God so loved the world", { timeout: 5 * timeoutMs })
        await window.locator(".panel").getByText("Add to service", { exact: true }).click({ timeout: timeoutMs })
        const serviceScripture = window.locator("#projectArea").getByText("John 3,16")
        await expect(serviceScripture).toHaveCount(1, { timeout: 5 * timeoutMs })

        // In the service a song opens on the Present page, and a scripture on the Bible page
        await serviceItems.first().click({ timeout: timeoutMs })
        await expect(window.locator(".songTools")).toBeVisible({ timeout: timeoutMs })
        await expect(biblePage).toHaveCount(0, { timeout: timeoutMs })
        await serviceScripture.click({ timeout: timeoutMs })
        await expect(window.locator(".panel .reference")).toHaveText("John 3:16", { timeout: 5 * timeoutMs })

        // The search offers to ask an AI, which is connected first
        await bibleSearch.fill("the short man who climbed a tree", { timeout: timeoutMs })
        await biblePage.locator(".askAi").click({ timeout: 5 * timeoutMs })
        const connect = window.locator(".popup")
        await connect.locator(".aiChoice").filter({ hasText: "Another AI" }).click({ timeout: timeoutMs })
        await connect.getByLabel("Address").fill(`http://127.0.0.1:${pretendAi.address().port}/v1`, { timeout: timeoutMs })
        await connect.getByLabel("API key").fill("test-key", { timeout: timeoutMs })
        await expect(connect.locator(".model .dropdown-trigger")).toContainText("pretend", { timeout: 5 * timeoutMs })
        await connect.locator(".testSave").click({ timeout: timeoutMs })
        await expect(connect).toHaveCount(0, { timeout: 10 * timeoutMs })

        // The question waits in the field of the chat
        const chat = biblePage.locator(".bibleChat")
        const chatField = chat.locator("textarea")
        await expect(chatField).toHaveValue("the short man who climbed a tree", { timeout: timeoutMs })
        await chatField.press("Enter")
        const card = chat.locator(".card").filter({ hasText: "Luke 19:1-10" })
        await card.locator(".open").click({ timeout: 10 * timeoutMs })
        await expect(card).toHaveClass(/isSelected/, { timeout: 5 * timeoutMs })
        await card.locator(".add button").click({ timeout: timeoutMs })
        await expect(window.locator("#projectArea").getByText(/^Luke 19/)).toHaveCount(1, { timeout: 5 * timeoutMs })
        // the list on the right is at Luke now, so the screen is checked by its picture
        const screenPicture = window.locator("#previewArea")
        await expect(screenPicture).toContainText("For God so loved the world", { timeout: timeoutMs })
        await expect(screenPicture).not.toContainText("Zacchaeus", { timeout: timeoutMs })
        await biblePage.getByRole("button", { name: "Ask AI", exact: true }).click({ timeout: timeoutMs })
        await expect(chat).toHaveCount(0, { timeout: timeoutMs })

        // The search at the bottom leads to the page too, with the same words
        await serviceItems.first().click({ timeout: timeoutMs })
        await drawer.locator("input.drawer_search").fill("loved the world", { timeout: timeoutMs })
        await drawer.locator("#searchBible").click({ timeout: 5 * timeoutMs })
        await expect(bibleSearch).toHaveValue("loved the world", { timeout: timeoutMs })
        await bibleSearch.press("Escape")
        await drawer.locator("input.drawer_search").press("Escape")
        await serviceItems.first().click({ timeout: timeoutMs })
        await expect(window.locator(".songTools")).toBeVisible({ timeout: timeoutMs })

        // There is no Edit tab, an overlay opens its editor from the menu, and "Go back" closes it
        await expect(window.locator(".top").getByText("Edit", { exact: true })).toHaveCount(0)
        await window.locator("#overlays").click({ timeout: timeoutMs })

        // Something on the screen can be taken off by its name, and the words stay
        await window.locator(".drawer .context[class*='#overlay_card']").first().click({ timeout: timeoutMs })
        const onScreenOverlay = window.locator(".onScreenItem", { hasText: "Clock" })
        await onScreenOverlay.click({ timeout: timeoutMs })
        await expect(onScreenOverlay).toHaveCount(0, { timeout: timeoutMs })
        await expect(window.locator("#previewArea").getByText("On screen now")).toBeVisible({ timeout: timeoutMs })

        // The plus button adds an overlay to the service without showing it
        await window.locator(".drawer .add.isCard button").first().click({ timeout: timeoutMs })
        await expect(window.locator("#projectArea").getByText("Clock", { exact: true })).toHaveCount(1, { timeout: timeoutMs })
        await expect(onScreenOverlay).toHaveCount(0)

        await window.locator(".drawer .context[class*='#overlay_card']").first().click({ button: "right", timeout: timeoutMs })
        await window.locator(".contextMenu").getByText("Edit", { exact: true }).click({ timeout: timeoutMs })
        await expect(window.locator(".center .editor")).toBeVisible({ timeout: timeoutMs })
        await window.locator("#closeEditor").click({ timeout: timeoutMs })
        await expect(window.locator(".center .editor")).toHaveCount(0, { timeout: timeoutMs })

        // A new service gets the name of the next Sunday, and opens the library to add items from
        await window.locator("[data-title='Services'], .header .left button").first().click({ timeout: timeoutMs })
        await window.locator("#newService").click({ timeout: timeoutMs })
        await expect(window.locator(".serviceName .text")).toHaveText(/^Sunday service, /, { timeout: timeoutMs })
        await expect(drawer.locator("button#closeDrawer")).toBeVisible({ timeout: timeoutMs })

        // A pasted link becomes an item in the service, and one button shows it
        await window.locator(".addButton").first().click({ timeout: timeoutMs })
        await window.locator(".addMenu").getByText("Link", { exact: true }).click({ timeout: timeoutMs })
        await window.locator("#link").fill("not a link", { timeout: timeoutMs })
        await expect(window.locator("#addLink")).toBeDisabled({ timeout: timeoutMs })
        await window.locator("#link").fill("https://example.com/", { timeout: timeoutMs })
        await window.locator("#addLink").click({ timeout: timeoutMs })
        await expect(window.locator("#projectArea").getByText("example.com", { exact: true })).toHaveCount(1, { timeout: timeoutMs })
        await window.locator("#showItem").click({ timeout: timeoutMs })
        await expect(window.locator(".onScreenItem").getByText("example.com")).toBeVisible({ timeout: timeoutMs })
        await expect(window.locator("#showItem")).toHaveCount(0)

        // Chosen files are added too, and each one knows if it's a picture or a sound
        const soundPath = join(tmpDataFolder.name, "Bell.wav")
        writeFileSync(soundPath, "")
        const files = [join(appPath, "public", "icon.png"), soundPath]
        await electronApp.evaluate(async ({ dialog }, filePaths) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths })
        }, files)
        await window.locator(".addButton").first().click({ timeout: timeoutMs })
        await window.locator(".addMenu").getByText("Import", { exact: true }).click({ timeout: timeoutMs })
        await expect(window.locator("#projectArea").getByText("Bell", { exact: true })).toHaveCount(1, { timeout: timeoutMs })
        await expect(window.locator("#showItem")).toHaveCount(0)
        await window.locator("#projectArea").getByText("icon", { exact: true }).click({ timeout: timeoutMs })
        await expect(window.locator("#showItem")).toBeVisible({ timeout: timeoutMs })

        // Manual save via keyboard shortcut (Ctrl+S) — robust across menu changes; the app also auto-saves
        await window.keyboard.press("Escape")
        await window.keyboard.press("Control+s")
        await delay(5_000)
    } catch (ex) {
        console.log("Taking screenshot")
        await window.screenshot({ path: "test-output/screenshots/failed.png" })
        throw ex
    } finally {
        pretendAi.closeAllConnections()
        pretendAi.close()
    }

    // Close after finishing
    console.log("Closing app...")
    // Race shutdown with a timeout to avoid hanging CI on Linux.
    const electronProcess = electronApp.process()
    await Promise.race([electronApp.close(), delay(5_000)]).catch(() => {})
    try {
        if (electronProcess?.pid && !electronProcess.killed) electronProcess.kill("SIGKILL")
    } catch {
        // already exited
    }
    await delay(1_000)
    console.log("App closed!")

    tmpDataFolder.removeCallback()
    tmpSettingFolder.removeCallback()
    console.log("DONE!")
})
