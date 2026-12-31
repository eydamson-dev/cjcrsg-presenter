/*
 * Drives Microsoft PowerPoint on Windows. Run with: cscript //Nologo //E:JScript powerpoint-connector.js
 *
 * Reads one JSON command per line and answers with one line of JSON, in the same order.
 * Only ASCII goes in and out: every other character must be written as \uXXXX, as cscript reads and writes in the code page of the PC.
 * How PowerPoint behaves, and why some things are done the way they are: docs/POWERPOINT.md
 *
 * This is the JScript of Windows (ES3): no let, const, arrow functions, JSON, trim or array helpers, and no comma after the last item
 * of a call: one mistake and the script does not start. Format it with config/formatting/.prettierrc.yaml only.
 */

var TRUE = -1 // msoTrue
var FALSE = 0

var shell = new ActiveXObject("WScript.Shell")
var files = new ActiveXObject("Scripting.FileSystemObject")

// ---- text ----

function quote(text) {
    var out = ""
    text = String(text)
    for (var i = 0; i < text.length; i++) {
        var code = text.charCodeAt(i)
        var char = text.charAt(i)
        if (code < 32 || code > 126 || char === '"' || char === "\\") out += "\\u" + ("000" + code.toString(16)).slice(-4)
        else out += char
    }
    return '"' + out + '"'
}

function toJson(value) {
    if (value === null || value === undefined) return "null"
    if (typeof value === "string") return quote(value)
    if (typeof value !== "object") return String(value)

    var parts = []
    if (value instanceof Array) {
        for (var i = 0; i < value.length; i++) parts.push(toJson(value[i]))
        return "[" + parts.join(",") + "]"
    }
    for (var key in value) parts.push(quote(key) + ":" + toJson(value[key]))
    return "{" + parts.join(",") + "}"
}

function fromJson(text) {
    // only data may reach eval: take out strings, numbers and words, and nothing but punctuation may be left
    var rest = text
        .replace(/"(?:[^"\\\x00-\x1f]|\\["\\\/bfnrt]|\\u[0-9a-fA-F]{4})*"/g, "0")
        .replace(/\b(?:true|false|null)\b/g, "0")
        .replace(/-?\d+(?:\.\d+)?/g, "0")
    if (!/^[\s0,:{}\[\]]*$/.test(rest)) throw problem("bad-command", "This is not JSON")
    return eval("(" + text + ")")
}

function problem(code, message) {
    var error = new Error(message)
    error.code = code
    return error
}

// ---- the PowerPoint app ----

var app = null
var startedHere = false
var quitting = false

function readRegistry(name) {
    try {
        return shell.RegRead(name)
    } catch (e) {
        return null
    }
}

function installed() {
    var id = readRegistry("HKCR\\PowerPoint.Application\\CLSID\\")
    if (!id) return false
    // 32-bit Office on 64-bit Windows is only in the second place
    return !!(readRegistry("HKCR\\CLSID\\" + id + "\\LocalServer32\\") || readRegistry("HKCR\\WOW6432Node\\CLSID\\" + id + "\\LocalServer32\\"))
}

function isRunning() {
    var service = GetObject("winmgmts:\\\\.\\root\\cimv2")
    return service.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name = 'POWERPNT.EXE'").Count > 0
}

function powerPoint() {
    try {
        if (app && app.Version) return app
    } catch (e) {
        // it was closed or it crashed
    }

    app = null
    playing = null
    reading = {}
    if (!installed()) throw problem("no-powerpoint", "PowerPoint is not installed")

    // the one that was told to quit needs some seconds, and must not be used again
    for (var i = 0; quitting && i < 40 && isRunning(); i++) WScript.Sleep(250)
    quitting = false

    var wasRunning = isRunning()
    app = new ActiveXObject("PowerPoint.Application")
    startedHere = !wasRunning
    return app
}

function quitWhenUnused() {
    if (!app || !startedHere) return
    try {
        // the user may have opened something in the PowerPoint that was started here
        if (app.Presentations.Count > 0 || app.ProtectedViewWindows.Count > 0) return
        app.Quit()
        quitting = true
    } catch (e) {}
    app = null
}

// ---- the file ----

function samePath(a, b) {
    return String(a).toLowerCase() === String(b).toLowerCase()
}

function isOpen(path) {
    var list = app.Presentations
    for (var i = 1; i <= list.Count; i++) {
        if (samePath(list.Item(i).FullName, path)) return true
    }
    return false
}

// Returns { path, presentation, copy }
function openFile(path) {
    powerPoint()
    path = files.GetAbsolutePathName(path)
    if (!files.FileExists(path)) throw problem("no-file", "The file does not exist")

    // The user has it open: show what is saved, from a copy, so the settings of a show never reach the user's own window
    var copy = ""
    if (isOpen(path)) {
        copy = files.BuildPath(files.GetSpecialFolder(2), files.GetTempName().replace(/\.tmp$/, "") + "." + files.GetExtensionName(path))
        files.CopyFile(path, copy)
    }

    var alerts = app.DisplayAlerts
    var security = app.AutomationSecurity
    try {
        app.DisplayAlerts = 1 // ppAlertsNone
        app.AutomationSecurity = 3 // msoAutomationSecurityForceDisable: no macros
        // with a password in the name, a locked file gives an error and not a window that asks for it
        return { path: path, presentation: app.Presentations.Open((copy || path) + "::-::", TRUE, FALSE, FALSE), copy: copy }
    } catch (e) {
        removeFile(copy)
        throw problem("cannot-open", e.message)
    } finally {
        try {
            app.DisplayAlerts = alerts
            app.AutomationSecurity = security
        } catch (e) {}
    }
}

function closeFile(file) {
    try {
        file.presentation.Saved = TRUE
        file.presentation.Close()
    } catch (e) {
        // PowerPoint closes a file without a window itself when its show ends
    }
    removeFile(file.copy)
}

function removeFile(path) {
    if (!path) return
    try {
        files.DeleteFile(path, true)
    } catch (e) {}
}

function placeholderText(shapes, types) {
    for (var i = 1; i <= shapes.Count; i++) {
        var shape = shapes.Item(i)
        if (shape.Type !== 14 /* msoPlaceholder */ || !types[shape.PlaceholderFormat.Type]) continue
        if (shape.HasTextFrame && shape.TextFrame.HasText) return String(shape.TextFrame.TextRange.Text)
    }
    return ""
}

// A file is read in parts, so a press never waits for all of it. By the folder for the pictures: { file }, open between the parts.
var reading = {}
var PART_TIME = 1000

function readSlides(data) {
    powerPoint()
    var part = reading[data.folder] || (reading[data.folder] = { file: null })
    var answer
    try {
        if (!part.file) part.file = openFile(data.path)
        answer = exportSlides(part.file.presentation, data.folder, data.from || 1)
    } catch (e) {
        endReading(data.folder)
        throw e
    }
    if (!answer.more) endReading(data.folder)
    return answer
}

function endReading(folder) {
    if (reading[folder] && reading[folder].file) closeFile(reading[folder].file)
    delete reading[folder]
}

// Or the show would take the file that is being read for one the user has open, and play a copy. The next part opens it again.
function releaseRead(path) {
    for (var folder in reading) {
        var file = reading[folder].file
        if (!file || !samePath(file.path, files.GetAbsolutePathName(path))) continue
        closeFile(file)
        reading[folder].file = null
    }
}

function exportSlides(presentation, folder, from) {
    if (!files.FolderExists(folder)) files.CreateFolder(folder)

    var width = 960
    var height = Math.round((width * presentation.PageSetup.SlideHeight) / presentation.PageSetup.SlideWidth)
    var list = []
    var count = presentation.Slides.Count
    var started = new Date().getTime()

    for (var i = from; i <= count; i++) {
        if (list.length && new Date().getTime() - started >= PART_TIME) break
        var slide = presentation.Slides.Item(i)
        var image = files.BuildPath(folder, i + ".png")
        slide.Export(image, "PNG", width, height)

        list.push({
            image: image,
            // title, center title, vertical title
            title: placeholderText(slide.Shapes, { 1: true, 3: true, 5: true }).replace(/\s+/g, " "),
            // the body only: the page number, date, header and footer are placeholders too
            notes: placeholderText(slide.NotesPage.Shapes, { 2: true }).replace(/\r\n?|\x0b|\u2028/g, "\n"),
            hidden: slide.SlideShowTransition.Hidden !== FALSE
        })
    }

    return { slides: list, width: width, height: height, more: from + list.length <= count }
}

// ---- the show ----

// the file of openFile, with { last, loops }
var playing = null

function showWindow() {
    if (!playing) return null
    try {
        return playing.presentation.SlideShowWindow
    } catch (e) {
        return null
    }
}

function needShow() {
    var show = showWindow()
    if (!show) throw problem("not-running", "No show is running")
    return show
}

function lastSlide(presentation) {
    for (var i = presentation.Slides.Count; i > 1; i--) {
        if (presentation.Slides.Item(i).SlideShowTransition.Hidden === FALSE) return i
    }
    return 1
}

// Runs the action with other values in the options of PowerPoint, and puts back what was there, also after an error
function withOptions(values, action) {
    var folder = "HKCU\\Software\\Microsoft\\Office\\" + app.Version + "\\PowerPoint\\Options\\"
    var before = {}
    var name
    for (name in values) before[name] = readRegistry(folder + name)

    try {
        for (name in values) writeOption(folder + name, values[name])
        return action()
    } finally {
        for (name in before) {
            try {
                if (before[name] === null) shell.RegDelete(folder + name)
                else writeOption(folder + name, before[name])
            } catch (e) {}
        }
    }
}

function writeOption(name, value) {
    shell.RegWrite(name, value, typeof value === "number" ? "REG_DWORD" : "REG_SZ")
}

function startShow(data) {
    endShow()
    releaseRead(data.path)
    playing = openFile(data.path)
    try {
        runShow(data)
    } catch (e) {
        stopShow()
        throw e
    }
    return showState()
}

function runShow(data) {
    var presentation = playing.presentation
    var inWindow = data.mode === "window"
    if (!presentation.Slides.Count) throw problem("no-slides", "The presentation has no slides")

    var settings = presentation.SlideShowSettings
    settings.RangeType = 1 // ppShowAll, or the numbers do not match the list of slides
    settings.ShowType = inWindow ? 2 : 1 // ppShowTypeWindow, ppShowTypeSpeaker

    playing.last = lastSlide(presentation)
    playing.loops = settings.LoopUntilStopped !== FALSE
    // a last slide with a time goes on to the black "End of slide show" page by itself
    if (!playing.loops) presentation.Slides.Item(playing.last).SlideShowTransition.AdvanceOnTime = FALSE

    var options = { UseMonMgr: 0 } // presenter view
    if (!inWindow && data.monitor) {
        options.UseAutoMonSelection = 0
        options.DisplayMonitor = data.monitor
    }
    withOptions(options, function () {
        settings.ShowPresenterView = FALSE
        if (inWindow) settings.ShowScrollbar = FALSE
        settings.Run()
    })

    if (inWindow) placeWindow(presentation.SlideShowWindow, data.bounds || { x: 0, y: 0, width: 1280, height: 720 })
}

// The app mirrors this window, and hides it behind its own. It must stay on a monitor: PowerPoint does not draw what is outside of all of them.
// The bounds are those of Electron (96 to an inch), and PowerPoint counts in points (72 to an inch).
function placeWindow(show, bounds) {
    show.Left = bounds.x * 0.75
    show.Top = bounds.y * 0.75
    show.Width = bounds.width * 0.75
    show.Height = bounds.height * 0.75
}

function showState() {
    var show = showWindow()
    if (!show) return { running: false }

    var view = show.View
    // the title of the show's window has the name in it: the app finds the window to mirror by it
    var out = { running: true, name: playing.presentation.Name, state: view.State, slides: playing.presentation.Slides.Count, position: playing.last, click: 0, clicks: 0, atEnd: true }
    if (out.state === 5 /* ppSlideShowDone */) return out

    out.position = view.Slide.SlideIndex
    out.clicks = view.GetClickCount()
    out.click = Math.max(0, view.GetClickIndex()) // -1 is before the effects that start by themselves
    out.atEnd = !playing.loops && out.position >= playing.last && out.click >= out.clicks
    return out
}

// PowerPoint can pause the effects of a show that is not in front. The app takes the focus back after the answer.
function move(action) {
    var show = needShow()
    show.Activate()
    action(show.View)
    return showState()
}

function endShow() {
    var show = showWindow()
    if (show) {
        try {
            show.View.Exit()
        } catch (e) {}
    }
    if (playing) closeFile(playing)
    playing = null
}

function stopShow() {
    endShow()
    // or its empty window stays on the screen
    quitWhenUnused()
    return { running: false }
}

// ---- commands ----

var commands = {
    CHECK: function () {
        return { installed: installed() }
    },
    READ: function (data) {
        return readSlides(data)
    },
    START: function (data) {
        return startShow(data)
    },
    NEXT: function () {
        needShow()
        var state = showState()
        // one press more is the black "End of slide show" page
        if (state.atEnd) return state
        return move(function (view) {
            view.Next()
        })
    },
    PREV: function () {
        return move(function (view) {
            view.Previous()
        })
    },
    GOTO: function (data) {
        return move(function (view) {
            view.GotoSlide(data.slide, TRUE)
            // the effects that were done, when the show was started again
            if (data.click) view.GotoClick(data.click)
        })
    },
    FIRST: function () {
        return move(function (view) {
            view.First()
        })
    },
    STATE: showState,
    STOP: stopShow
}

while (!WScript.StdIn.AtEndOfStream) {
    var line = WScript.StdIn.ReadLine()
    if (!line) continue

    var answer
    try {
        var data = fromJson(line)
        if (!commands.hasOwnProperty(data.command)) throw problem("bad-command", "Unknown command: " + data.command)
        answer = commands[data.command](data)
    } catch (error) {
        answer = { error: error.code || "failed", message: error.message }
    }
    WScript.StdOut.WriteLine(toJson(answer))
    // PowerPoint only quits when the last object of it is gone here. Inside the command some are still in use.
    if (quitting) CollectGarbage()
}

// the app was closed, or it crashed: nothing may stay on the screen
for (var folder in reading) endReading(folder)
stopShow()
