# How PowerPoint is driven

`public/assets/bin/powerpoint-connector.js` runs with `cscript //Nologo //E:JScript` on Windows. It reads one line of JSON for each command and
answers with one line, in the same order. Only ASCII goes through: write every other character as `\uXXXX`.

| Command | Answer |
| --- | --- |
| `{"command":"CHECK"}` | `installed`. PowerPoint is not started |
| `READ` + `path`, `folder`, `from` | `slides` (`image`, `id`, `title`, `notes`, `hidden`) from that number, `width`, `height`, `more`, `unsaved` (the user has it open with changes). About a second of slides each time. A running show is not touched |
| `START` + `path`, `mode` (`screen`, `window`), `monitor` (`\\.\DISPLAY2`), `bounds`, `slide`, `click` | the state |
| `START` + `renew` | goes over to the file as it is now, at the same slide and effect. The show before goes on until then, and after an error |
| `NEXT`, `PREV`, `FIRST`, `GOTO` + `slide`, `STATE` | the state: `running`, `name`, `state`, `slides`, `position`, `click`, `clicks`, `atEnd`, `moving` (a transition), `typing` (the user works in PowerPoint: leave the focus there). `theirs` with `saved` and `edited` (the slide open in the user's window), or `opened` (the user opened the file since) |
| `ORDER` | `ids` of the slides of the show, in order |
| `SLIDE` + `id`, `image` | `slide`, one as in `READ`, or `gone` |
| `STOP` | `running: false`. Closing the input does the same, so nothing stays on the screen when the app crashes |

An error is `error` (`no-powerpoint`, `no-file`, `cannot-open`, `no-slides`, `not-running`, `busy`, `bad-command`, `failed`) and `message`. The message is in the
language of Windows: do not show it.

## What was tried

2026-12-31, in the Windows 11 VM with Microsoft 365 PowerPoint, Electron 45 and two virtual monitors of 1280x800. The "app" was a small Electron
window with a text field, not this app. The finished app is below, "In the finished app". "Goes on" means that pictures taken during an effect of 8 seconds showed it moving.

| Tried | Result |
| --- | --- |
| **Screen**: full screen on monitor 2, the app has the focus | Stays in view, effects go on, `state` stays 1 |
| Real mouse click and typing in the app meanwhile, also at 125 % scale | All keys arrive in the app, also those typed during a `NEXT`. PowerPoint never covers the app |
| See-through, always-on-top Electron window above it | The overlay shows, and PowerPoint goes on drawing below it |
| Mirror of the full-screen show, for NDI and OBS | Live, without a title bar, also below the overlay |
| `DisplayMonitor` with PowerPoint already running | It is read at each start of a show. A name that does not exist: PowerPoint chooses a monitor itself |
| **Window**: the app covers it completely | Effects go on, the mirror is live. The mirror has the title bar of the window |
| Window outside all monitors, or only 2 points inside | The mirror stands still. So the window must be behind the app |
| Registry values after a show, and after an error while they were changed; with and without values that were there before | The same as before |
| The same file open by the user with changes that are not saved, and a second file | Both untouched, PowerPoint stays open |
| Slides with times | Stops on the last slide, not on the black page. A looping file loops |
| The show ended from another program, PowerPoint killed | `running: false`, and `START` works again |
| Password, missing file, file without slides, file from the internet | An error, an error, an error, opens. No window asks for anything |
| Tamil in a file name, a title and notes; Burmese, Chinese, an emoji and line breaks in notes | Right |

## Changes while it plays

2026-12-31, in the same VM, with the connector alone. The typing was done with real keys, the other changes with commands to PowerPoint. "Film" is a picture of monitor 2 about 25 times a second. Way 1, the show plays the file that the
user has open, works. So the ways with a copy after each change, and after a save only, were not needed for it.

| Tried | Result |
| --- | --- |
| Typing in the slide that shows, a moved box, a new slide before and after, Undo, a changed text between two effects; nothing saved | All at once on the screen, at the same slide and effect |
| The slide that shows is deleted, also the last one | PowerPoint goes to the next one, or to the new last one |
| The user types while the show moves by a command | All letters arrive in the user's text, none moves the show |
| Next while the user types in PowerPoint, with effects that take time | PowerPoint does not play them then. The connector shows them at their end, so one press is still one step |
| 30 letters typed while the slides are read each second | None is lost |
| A menu, or the "Save as" window, open in PowerPoint | The commands still work. A refusal was not seen; the connector tries for 5 seconds |
| The user opens the file while a read-only show of it plays | They got the file of the app, read-only. So the app always plays and reads a copy, and goes over to the user's file when it is open. Then saving works |
| `START` with `renew`: to a new file, to the user's file; film | No desktop, no black, no first slide |
| Slide 4 shows, and is gone in the new file | Slide 3 |
| A file of which only the first 9000 bytes are there | An error, the show goes on |
| The user closes the file while it plays | The show is gone with it. It starts again from the saved file at the same slide. The desktop can be seen for up to two seconds |
| After `STOP`, and when the app crashes | The user's window is at its slide, `Saved` and the settings are as before |
| `GotoClick`: start at slide 5 after 2 of 3 effects | Right, but it plays the last effect again. `GotoClick` of the next one and then `Previous` shows it at its end. `-2`, "after all", shows nothing |
| A file of 60 slides read in 3 parts, `NEXT` after each | Each press worked and answered in 60 to 580 ms |

- **The user's window moves with the show.** PowerPoint does that, after a transition only when it ends. The connector puts back the slide and the text
  cursor. It can be seen for a moment. In the notes below the slide the cursor was not tried.
- **The lock does not hold what is typed.** PowerPoint draws in the running show by itself, and the app cannot stop it. What waits for the lock: a file that was
  saved elsewhere, and going over to the user's file. A file that the user closes starts again also while locked, or the desktop would stay.
- **A new version** is taken when its size and time stay the same for a second, and when nobody typed for a second (10 seconds at most), as the new
  show takes the focus for a moment. NDI and OBS show the picture of the slide until the new window is found.
- **What the app reads again:** the slide that shows, the next one and the one open in the user's window each second, one other in turn, and all of them
  4 seconds after the last change. A picture that is the same is not sent.
- **A last slide with a time:** the time is taken off in the copy that plays, never in the user's file, as a save during the show would keep that. So a file
  that the user has open with such a slide is not played: the saved file is, and changes show after a save. A time that is given during the show makes it go over.
- **OneDrive:** PowerPoint can give a web address for a file that is open from there. It is not found as the same file then, and changes show after a save.
  This was not tried.

**Not tried:** the church's computer, NDI and OBS with the finished app, a real projector, monitors with different scales, a monitor that is unplugged during a show, slides with video or sound, 32-bit Office.

## In the finished app

2026-12-31, the owner went through it in the same VM, with two monitors of 1280x800, and accepted it: importing, playing, opening another item, a song in its
place, Clear, an overlay on top, typing and adding a picture in PowerPoint without saving, a save, and the Stage page with slides and notes. The start took about 3
seconds, and Next 0.6 to 1.4 seconds.

- **Notes on the stage** come from the "Slide notes" item. A text with `{slide_notes}` stays empty for a PowerPoint.
- **Seen once:** `POWERPNT.EXE` started with the path of the file that was playing did not open it. The same as a double click, through `explorer.exe`, did.
  The cause is not known.

## Good to know

- **Monitor names.** Electron does not give the Windows name of a `Display`. Get the names with their bounds from PowerShell, and take the one whose bounds
  are those of `screen.dipToScreenRect(null, display.bounds)`. The first line is needed, or the bounds are wrong on a scaled monitor. It takes about a second.

  ```powershell
  Add-Type 'using System;using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern bool SetProcessDpiAwarenessContext(IntPtr v);}'
  [void][D]::SetProcessDpiAwarenessContext([IntPtr]-4); Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.Screen]::AllScreens | % { "$($_.DeviceName) $($_.Bounds)" }
  ```

- **The output is above PowerPoint** and see-through while it shows it, so overlays are on top (`setPowerPointBehind`). Only the window on the monitor:
  the capture for NDI and OBS, and the pictures in the app, show the mirror. Without a graphics card there is no page of its own for the capture. Then an
  output that is also sent to NDI shows the mirror on the monitor too.
- **No desktop between two shows.** The output covers PowerPoint first, and `STOP` or the next `START` comes 150 ms later.
- **`bounds`** is for `window`: `getBounds()` of the app's window, so PowerPoint is exactly behind it. When the app is moved or minimized, it can be seen.
- **The window to mirror** has `name` in its title. PowerPoint has no window handle to ask for. Take the mirror away before `STOP`: the window
  becomes an empty PowerPoint for about 3 seconds.
- **Focus.** `START` brings PowerPoint to the front: give the focus back to the app after it, and after each step.
- **Read in parts.** One command at a time, so the app asks for the next part only when the presses before it are done. Opening the file is in the first part.
- **The way is chosen again** when an output is turned on or off: the show starts again at the same slide and effect.
- **Presses.** `clicks - click` is what is left on the slide. While an effect still plays, one `NEXT` only finishes it and the numbers stay the same.
- **`atEnd`**: the last slide that is not hidden has no press left. `NEXT` then does nothing, as one more is the black "End of slide show" page.
- **Slow answers.** In the VM, without a graphics card, `START` took 2 to 5 seconds and a step up to 4 seconds while an effect played.
- **A second monitor in the VM**: a `compose.override.yml` with `ARGUMENTS: "-device virtio-gpu-pci,id=video1"`. Delete it after.

Way for the church's screen: screen

Changes while it plays: live
