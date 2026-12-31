# How PowerPoint is driven

`public/assets/bin/powerpoint-connector.js` runs with `cscript //Nologo //E:JScript` on Windows. It reads one line of JSON for each command and
answers with one line, in the same order. Only ASCII goes through: write every other character as `\uXXXX`.

| Command | Answer |
| --- | --- |
| `{"command":"CHECK"}` | `installed`. PowerPoint is not started |
| `READ` + `path`, `folder`, `from` | `slides` (`image`, `title`, `notes`, `hidden`) from that number, `width`, `height`, `more`. About a second of slides each time. A running show is not touched |
| `START` + `path`, `mode` (`screen`, `window`), `monitor` (`\\.\DISPLAY2`), `bounds` | the state |
| `NEXT`, `PREV`, `FIRST`, `GOTO` + `slide` (+ `click`), `STATE` | the state: `running`, `name`, `state`, `slides`, `position`, `click`, `clicks`, `atEnd` |
| `STOP` | `running: false`. Closing the input does the same, so nothing stays on the screen when the app crashes |

An error is `error` (`no-powerpoint`, `no-file`, `cannot-open`, `no-slides`, `not-running`, `bad-command`, `failed`) and `message`. The message is in the
language of Windows: do not show it.

## What was tried

2026-12-31, in the Windows 11 VM with Microsoft 365 PowerPoint, Electron 45 and two virtual monitors of 1280x800. The "app" was a small Electron
window with a text field, not this app: A11 is still to be looked at in the finished app. "Goes on" means that pictures taken during an effect of 8 seconds showed it moving.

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
| The same file open by the user with changes that are not saved, and a second file | Both untouched, PowerPoint stays open. The show plays the saved file, from a copy |
| Slides with times | Stops on the last slide, not on the black page. A looping file loops |
| The show ended from another program, PowerPoint killed | `running: false`, and `START` works again |
| Password, missing file, file without slides, file from the internet | An error, an error, an error, opens. No window asks for anything |
| Tamil in a file name, a title and notes; Burmese, Chinese, an emoji and line breaks in notes | Right |

**Not tried:** a real projector, monitors with different scales, a monitor that is unplugged during a show, slides with video or sound, 32-bit Office.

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
- **The way is chosen again** when an output is turned on or off: the show starts again at the same slide and effect. `GotoClick` was not tried.
- **Presses.** `clicks - click` is what is left on the slide. While an effect still plays, one `NEXT` only finishes it and the numbers stay the same.
- **`atEnd`**: the last slide that is not hidden has no press left. `NEXT` then does nothing, as one more is the black "End of slide show" page.
- **Slow answers.** In the VM, without a graphics card, `START` took 2 to 5 seconds and a step up to 4 seconds while an effect played.
- **A second monitor in the VM**: a `compose.override.yml` with `ARGUMENTS: "-device virtio-gpu-pci,id=video1"`. Delete it after.

Way for the church's screen: screen
