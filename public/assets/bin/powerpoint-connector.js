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

// PowerPoint refuses everything while a menu, a window or a cell is open in it. One call each time, or a step would be done twice.
var PATIENCE = 5000

function isBusy(error) {
    return error.number === -2147418111 /* RPC_E_CALL_REJECTED */ || error.number === -2147417846 /* RPC_E_SERVERCALL_RETRYLATER */
}

function patient(action, limit) {
    var started = new Date().getTime()
    while (true) {
        try {
            return action()
        } catch (e) {
            if (!isBusy(e) || new Date().getTime() - started > (limit || PATIENCE)) throw e
            WScript.Sleep(100)
        }
    }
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
        if (isBusy(e)) return app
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

/** The one that the user has open. The copies that are opened here have no window, and another name. */
function openedByUser(path) {
    var list = app.Presentations
    for (var i = 1; i <= list.Count; i++) {
        var presentation = list.Item(i)
        if (samePath(presentation.FullName, path) && presentation.Windows.Count > 0) return presentation
    }
    return null
}

/** Its last slide goes on to the black "End of slide show" page by itself */
function isTimed(presentation) {
    if (!presentation.Slides.Count || presentation.SlideShowSettings.LoopUntilStopped !== FALSE) return false
    return presentation.Slides.Item(lastSlide(presentation)).SlideShowTransition.AdvanceOnTime !== FALSE
}

// Returns { path, presentation, copy, isTheirs, passedOver: the user has it open, but the copy is played }
function openFile(path) {
    powerPoint()
    path = files.GetAbsolutePathName(path)
    if (!files.FileExists(path)) throw problem("no-file", "The file does not exist")

    // what is changed there shows at once, also when it is not saved
    var theirs = patient(function () {
        return openedByUser(path)
    })
    // The time of a last slide must be taken off for the show, and never in the user's file: the saved one is played then
    var passedOver =
        !!theirs &&
        patient(function () {
            return isTimed(theirs)
        })
    if (theirs && !passedOver) return { path: path, presentation: theirs, copy: "", isTheirs: true }

    // Never the file itself: who opens it while it is open here gets this one, and cannot save
    var copy = files.BuildPath(files.GetSpecialFolder(2), files.GetTempName().replace(/\.tmp$/, "") + "." + files.GetExtensionName(path))
    files.CopyFile(path, copy)

    var alerts
    var security
    try {
        return patient(function () {
            alerts = app.DisplayAlerts
            security = app.AutomationSecurity
            app.DisplayAlerts = 1 // ppAlertsNone
            app.AutomationSecurity = 3 // msoAutomationSecurityForceDisable: no macros
            // with a password in the name, a locked file gives an error and not a window that asks for it
            return { path: path, presentation: app.Presentations.Open(copy + "::-::", TRUE, FALSE, FALSE), copy: copy, isTheirs: false, passedOver: passedOver }
        })
    } catch (e) {
        removeFile(copy)
        throw isBusy(e) ? e : problem("cannot-open", e.message)
    } finally {
        try {
            app.DisplayAlerts = alerts
            app.AutomationSecurity = security
        } catch (e) {}
    }
}

function closeFile(file) {
    if (file.isTheirs) return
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
        // the user can have closed it since the last part
        if (part.file && !isAlive(part.file)) part.file = null
        if (!part.file) part.file = openFile(data.path)
        answer = exportSlides(part.file.presentation, data.folder, data.from || 1)
        // these are not the slides of the file on the disk
        if (part.file.isTheirs && part.file.presentation.Saved === FALSE) answer.unsaved = true
    } catch (e) {
        endReading(data.folder)
        throw e
    }
    if (!answer.more) endReading(data.folder)
    return answer
}

function isAlive(file) {
    try {
        return !!file.presentation.Name
    } catch (e) {
        return isBusy(e)
    }
}

function endReading(folder) {
    if (reading[folder] && reading[folder].file) closeFile(reading[folder].file)
    delete reading[folder]
}

function exportSlides(presentation, folder, from) {
    if (!files.FolderExists(folder)) files.CreateFolder(folder)

    var list = []
    var count = presentation.Slides.Count
    var started = new Date().getTime()

    for (var i = from; i <= count; i++) {
        if (list.length && new Date().getTime() - started >= PART_TIME) break
        list.push(exportSlide(presentation, presentation.Slides.Item(i), files.BuildPath(folder, i + ".png")))
    }

    return { slides: list, width: PICTURE_WIDTH, height: pictureHeight(presentation), more: from + list.length <= count }
}

var PICTURE_WIDTH = 960

function pictureHeight(presentation) {
    return Math.round((PICTURE_WIDTH * presentation.PageSetup.SlideHeight) / presentation.PageSetup.SlideWidth)
}

function exportSlide(presentation, slide, image) {
    slide.Export(image, "PNG", PICTURE_WIDTH, pictureHeight(presentation))
    return {
        image: image,
        // the same after it was moved
        id: slide.SlideID,
        // title, center title, vertical title
        title: placeholderText(slide.Shapes, { 1: true, 3: true, 5: true }).replace(/\s+/g, " "),
        // the body only: the page number, date, header and footer are placeholders too
        notes: placeholderText(slide.NotesPage.Shapes, { 2: true }).replace(/\r\n?|\x0b|\u2028/g, "\n"),
        hidden: slide.SlideShowTransition.Hidden !== FALSE
    }
}

/** One slide of the file that is playing, as it is now. */
function readSlide(data) {
    needShow()
    var slide
    try {
        slide = playing.presentation.Slides.FindBySlideID(data.id)
    } catch (e) {
        if (isBusy(e)) throw e
        return { gone: true }
    }
    return { slide: exportSlide(playing.presentation, slide, data.image) }
}

function readOrder() {
    needShow()
    var slides = playing.presentation.Slides
    var ids = []
    for (var i = 1; i <= slides.Count; i++) ids.push(slides.Item(i).SlideID)
    return { ids: ids }
}

// ---- the show ----

// the file of openFile, with { data: of START, position, shown, moving, places }
var playing = null

function showWindow() {
    if (!playing) return null
    try {
        return patient(function () {
            return playing.presentation.SlideShowWindow
        })
    } catch (e) {
        // PowerPoint did not say that there is none
        if (isBusy(e)) throw e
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
    var before = data.renew ? playing : null
    // before a show ends, as that brings the user's own window to the front
    var typing = userWindow()
    if (!before) endShow()

    var shown = before && showWindow()
    var file = openFile(data.path)
    var place = { slide: data.slide || 1, click: data.click || 0 }
    try {
        if (shown) place = placeInNew(before, file.presentation)
    } catch (e) {
        closeFile(file)
        throw e
    }
    file.data = data
    playing = file
    try {
        runShow(data, place, shown)
    } catch (e) {
        // the one before goes on
        try {
            endShow()
        } catch (busy) {}
        playing = before
        if (!before) stopShow()
        throw e
    }

    if (before) {
        playing = before
        try {
            endShow()
        } catch (e) {}
        playing = file
    }
    return giveBack(typing)
}

/** Where the show is, in the new version of the file: the same slide, or the nearest one before it that is still there. */
function placeInNew(before, presentation) {
    var view = before.presentation.SlideShowWindow.View
    var isDone = view.State === 5
    var index = isDone ? lastSlide(before.presentation) : view.Slide.SlideIndex

    for (var i = index; i >= 1; i--) {
        try {
            var found = presentation.Slides.FindBySlideID(before.presentation.Slides.Item(i).SlideID)
            return { slide: found.SlideIndex, click: i === index && !isDone ? Math.max(0, view.GetClickIndex()) : 0 }
        } catch (e) {
            if (isBusy(e)) throw e
        }
    }
    return { slide: 1, click: 0 }
}

/** `shown` is the window of the show before: it stays in front until this one is at its place. */
function runShow(data, place, shown) {
    var presentation = playing.presentation
    var inWindow = data.mode === "window"
    var count = presentation.Slides.Count
    if (!count) throw problem("no-slides", "The presentation has no slides")

    var slide = Math.min(place.slide, count)
    var settings = presentation.SlideShowSettings
    var places = takePlaces()

    unchanged(function () {
        var before = { range: settings.RangeType, type: settings.ShowType, presenter: settings.ShowPresenterView, bar: settings.ShowScrollbar }
        // Or the first slide is seen for a moment. Not in the user's own file, as it can be undone there.
        var skipped = playing.isTheirs ? [] : startAt(presentation, slide)
        try {
            settings.RangeType = 1 // ppShowAll, or the numbers do not match the list of slides
            settings.ShowType = inWindow ? 2 : 1 // ppShowTypeWindow, ppShowTypeSpeaker

            var options = { UseMonMgr: 0 } // presenter view
            if (!inWindow && data.monitor) {
                options.UseAutoMonSelection = 0
                options.DisplayMonitor = data.monitor
            }
            withOptions(options, function () {
                settings.ShowPresenterView = FALSE
                if (inWindow) settings.ShowScrollbar = FALSE
                patient(function () {
                    settings.Run()
                })
            })
        } finally {
            for (var i = 0; i < skipped.length; i++) skipped[i].transition.Hidden = skipped[i].hidden
            // a show that runs does not look at them any more
            if (playing.isTheirs) {
                settings.RangeType = before.range
                settings.ShowType = before.type
                settings.ShowPresenterView = before.presenter
                settings.ShowScrollbar = before.bar
            }
        }
    })

    var show = presentation.SlideShowWindow
    if (shown) shown.Activate()
    if (inWindow) placeWindow(show, data.bounds || { x: 0, y: 0, width: 1280, height: 720 })
    if (show.View.Slide.SlideIndex !== slide) show.View.GotoSlide(slide, TRUE)
    goToClick(show.View, place.click)
    if (shown) show.Activate()
    putBack(places, shownSlide())
    playing.places = places
}

/** A show starts at the first slide that is not hidden. Returns what to put back. */
function startAt(presentation, slide) {
    var changed = []
    for (var i = 1; i <= slide; i++) {
        var transition = presentation.Slides.Item(i).SlideShowTransition
        var hidden = i < slide ? TRUE : FALSE
        if (transition.Hidden === hidden) continue
        changed.push({ transition: transition, hidden: transition.Hidden })
        transition.Hidden = hidden
    }
    return changed
}

/** What is changed here for the show is not something for the user to save. */
function unchanged(action) {
    var presentation = playing.presentation
    var wasSaved = presentation.Saved !== FALSE
    try {
        action()
    } finally {
        if (wasSaved) presentation.Saved = TRUE
    }
}

/** A last slide with a time goes on to the black "End of slide show" page by itself. The user can add another last one meanwhile. */
function holdLast(index, loops) {
    // never in the user's own file
    if (playing.isTheirs || loops) return
    var transition = playing.presentation.Slides.Item(index).SlideShowTransition
    if (transition.AdvanceOnTime === FALSE) return

    unchanged(function () {
        transition.AdvanceOnTime = FALSE
    })
}

// ---- the user who works in PowerPoint meanwhile ----

/** The window that the user types in. PowerPoint pauses the effects then, and a key must never land in the show. */
function userWindow() {
    try {
        return patient(function () {
            if (app.Active === FALSE) return null
            var show = showWindow()
            if (show && show.Active !== FALSE) return null
            return app.ActiveWindow
        })
    } catch (e) {
        return null
    }
}

function shownSlide() {
    try {
        return showWindow().View.Slide.SlideID
    } catch (e) {
        return 0
    }
}

// PowerPoint moves the user's own window to each slide of the show, and after a transition only when that has ended
function takePlaces() {
    var places = []
    if (!playing || !playing.isTheirs) return places
    try {
        var windows = playing.presentation.Windows
        for (var i = 1; i <= windows.Count; i++) {
            var place = { window: windows.Item(i), slide: windows.Item(i).View.Slide.SlideID, range: null }
            var selection = place.window.Selection
            if (selection.Type === 3 /* ppSelectionText */) place.range = selection.TextRange
            else if (selection.Type === 2 /* ppSelectionShapes */) place.range = selection.ShapeRange
            places.push(place)
        }
    } catch (e) {
        // a view without slides
    }
    return places
}

/** Only when it was moved to `shown`, the slide of the show. To any other one the user went. */
function putBack(places, shown) {
    for (var i = 0; i < places.length; i++) {
        var place = places[i]
        try {
            if (shown === place.slide || place.window.View.Slide.SlideID !== shown) continue
            place.window.View.GotoSlide(playing.presentation.Slides.FindBySlideID(place.slide).SlideIndex)
            if (place.range) place.range.Select()
        } catch (e) {}
    }
}

function giveBack(typing) {
    if (typing) {
        try {
            typing.Activate()
        } catch (e) {
            typing = null
        }
    }
    var state = showState()
    // the app does not take the focus then
    state.typing = !!typing
    return state
}

// The app mirrors this window, and hides it behind its own. It must stay on a monitor: PowerPoint does not draw what is outside of all of them.
// The bounds are those of Electron (96 to an inch), and PowerPoint counts in points (72 to an inch).
function placeWindow(show, bounds) {
    show.Left = bounds.x * 0.75
    show.Top = bounds.y * 0.75
    show.Width = bounds.width * 0.75
    show.Height = bounds.height * 0.75
}

/** `afterStep`: the user's place is known already. */
function showState(afterStep) {
    var show = showWindow()
    if (!show) {
        if (playing && playing.places) putBack(playing.places, playing.shown)
        // the user closed the file, and its show with it: it is not the end
        return { running: false, closedFile: !!playing && playing.isTheirs && !isAlive(playing) }
    }

    var presentation = playing.presentation
    // a time was given to the last slide of the user's file: the saved one takes its place
    if (playing.isTheirs && !afterStep && isTimed(presentation)) {
        playing.data.renew = true
        return startShow(playing.data)
    }

    var view = show.View
    var last = lastSlide(presentation)
    var loops = presentation.SlideShowSettings.LoopUntilStopped !== FALSE

    // the title of the show's window has the name in it: the app finds the window to mirror by it
    var out = { running: true, name: presentation.Name, state: view.State, slides: presentation.Slides.Count, position: last, click: 0, clicks: 0, atEnd: true, theirs: playing.isTheirs }
    if (out.state === 5 /* ppSlideShowDone */) return out

    out.position = view.Slide.SlideIndex
    out.clicks = view.GetClickCount()
    out.click = Math.max(0, view.GetClickIndex()) // -1 is before the effects that start by themselves
    out.atEnd = !loops && out.position >= last && out.click >= out.clicks

    // each question takes long during a transition, so the rest is for later
    out.moving = view.CurrentShowPosition === 0
    if (out.moving && afterStep) {
        playing.moving = true
        playing.position = out.position
        return out
    }

    holdLast(last, loops)
    // it went on by itself, by a time or a click in it, or the transition has ended
    if (playing.places && (playing.moving || playing.position !== out.position)) putBack(playing.places, shownSlide())
    playing.moving = out.moving
    playing.position = out.position
    playing.places = takePlaces()
    playing.shown = view.Slide.SlideID

    if (playing.isTheirs) {
        out.saved = presentation.Saved !== FALSE
        out.edited = editedSlide(presentation)
    } else out.opened = !playing.passedOver && !!openedByUser(playing.path)
    return out
}

function editedSlide(presentation) {
    try {
        return presentation.Windows.Item(1).View.Slide.SlideID
    } catch (e) {
        return 0
    }
}

// PowerPoint can pause the effects of a show that is not in front. The app takes the focus back after the answer.
function move(action, isForward) {
    var show = needShow()
    var typing = userWindow()
    var places = takePlaces()

    patient(function () {
        if (!typing) show.Activate()
    })
    patient(function () {
        action(show.View)
    })
    if (typing && isForward) finishEffects(show.View)

    // or it is put back by the state, as the position is another one
    playing.places = places
    var state = patient(function () {
        return showState(true)
    })
    state.typing = !!typing
    return state
}

/** Goes to where this many presses were done, with their effects at the end. */
function goToClick(view, click) {
    click = Math.min(click, view.GetClickCount())
    if (!click) return
    view.GotoClick(click)
    finishEffects(view)
}

/** They stand still while the user is in PowerPoint, so the last press would not be seen. "GotoClick" plays the last effect again. */
function finishEffects(view) {
    try {
        if (view.State === 5) return
        var click = Math.max(0, view.GetClickIndex())
        var slide = view.Slide
        if (!takesTime(slide, click)) return

        if (click < view.GetClickCount()) {
            view.GotoClick(click + 1)
            view.Previous()
            return
        }
        // this only ends the effect. It is not the last press for sure, so look.
        view.Next()
        if (view.State !== 5 && view.Slide.SlideIndex === slide.SlideIndex) return
        view.GotoSlide(slide.SlideIndex, TRUE)
        view.GotoClick(click)
    } catch (e) {}
}

/** 0 is what starts by itself, before the first press. */
function takesTime(slide, click) {
    var effects = slide.TimeLine.MainSequence
    var at = 0
    for (var i = 1; i <= effects.Count; i++) {
        var timing = effects.Item(i).Timing
        if (timing.TriggerType === 1 /* msoAnimTriggerOnPageClick */) at++
        if (at > click) return false
        // an effect without a time has 0.001
        if (at === click && (timing.Duration > 0.05 || timing.TriggerDelayTime > 0.05)) return true
    }
    return false
}

function endShow() {
    var show = showWindow()
    var places = takePlaces()
    var shown = shownSlide()
    if (show) {
        try {
            patient(function () {
                show.View.Exit()
            })
        } catch (e) {
            // it is still there, and can be asked for again
            if (isBusy(e)) throw e
        }
    }
    putBack(places, shown)
    if (playing) closeFile(playing)
    playing = null
}

function stopShow() {
    var typing = app ? userWindow() : null
    endShow()
    // or its empty window stays on the screen
    quitWhenUnused()
    return { running: false, typing: !!typing }
}

// ---- commands ----

var commands = {
    CHECK: function () {
        return { installed: installed() }
    },
    READ: function (data) {
        return readSlides(data)
    },
    SLIDE: function (data) {
        return readSlide(data)
    },
    ORDER: readOrder,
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
        }, true)
    },
    PREV: function () {
        return move(function (view) {
            view.Previous()
        })
    },
    GOTO: function (data) {
        return move(function (view) {
            view.GotoSlide(data.slide, TRUE)
        }, true)
    },
    FIRST: function () {
        return move(function (view) {
            view.First()
        }, true)
    },
    STATE: function () {
        return showState()
    },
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
        answer = { error: error.code || (isBusy(error) ? "busy" : "failed"), message: error.message }
    }
    WScript.StdOut.WriteLine(toJson(answer))
    // PowerPoint only quits when the last object of it is gone here. Inside the command some are still in use.
    if (quitting) CollectGarbage()
}

// the app was closed, or it crashed: nothing may stay on the screen
for (var folder in reading) endReading(folder)
patient(stopShow, 60000)
