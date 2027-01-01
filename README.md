# CJCRSG Presenter

A presentation app for our church: songs, announcements, pictures, videos and the Bible on the big screen. It is made to be
easy for volunteers who are not technical.

It is our own version of [FreeShow](https://github.com/ChurchApps/FreeShow) by ChurchApps, a free and open-source program.

![A song on the screen](docs/features/song.png)

## What it does

- **One screen for a service.** Edit in the middle, show on the right, and always see what is on the screen.
  Hide the tools when you want more room.
- **Easy to fill.** Pick songs from a window, or drag in pictures, videos, PowerPoints and other files.
- **Songs.** Type or paste the words on one page, or search the lyrics online. Click the words to show them.
- **Presentations.** Add text, pictures and timers with one press.
- **PowerPoint.** Play it with its effects and your notes beside it, or turn it into a presentation you can edit. Playing needs
  Microsoft PowerPoint on Windows.
- **Bible.** Search by place or by words, and the verse you pick is on the screen at once. Or show several verses together.
  Connect your own AI to ask in your own words.
- **Backgrounds.** Drag a picture, video or color onto a song or the verses.
- **Templates and overlays.** Edit them with the same tools as a presentation.
- **One search** for songs, presentations, media, audio and overlays.
- **Kept from FreeShow:** more than one output, stage display, phone remote, OBS, NDI, streaming, MIDI and imports from other
  programs.

See [everything that is different from FreeShow](docs/FEATURES.md).

The songs and names in the pictures are examples.

| A presentation | The Bible page |
| --- | --- |
| ![A presentation](docs/features/presentation.png) | ![The Bible page](docs/features/bible.png) |

| Ask an AI | Search in everything |
| --- | --- |
| ![The AI chat beside the Bible](docs/features/bible-ai.png) | ![Search in everything](docs/features/search.png) |

| Play a PowerPoint | Light colors |
| --- | --- |
| ![A PowerPoint that plays](docs/features/powerpoint.png) | ![Light colors](docs/features/light.png) |

## Install

**Linux:** open the terminal and paste this line. Paste it again later to get the newest version.

```bash
curl -fsSL https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.sh | bash
```

To try the newest test version, use this line:

```bash
curl -fsSL https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.sh | bash -s -- --beta
```

**Windows:** open PowerShell from the Start menu and paste this line. Paste it again later to get the newest version.

```powershell
irm https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.ps1 | iex
```

To try the newest test version, use this line:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.ps1))) -Beta
```

Or download the `.exe` file from the [releases](https://github.com/eydamson-dev/cjcrsg-presenter/releases) and open it.
If Windows says that it protected your PC, press "More info" and then "Run anyway".

For one version, such as an older one, put its number at the end of the line for test versions: `--version 1.7.0` in place of
`--beta` on Linux, `-Version 1.7.0` in place of `-Beta` on Windows. With automatic updates on, the app later updates itself again.

There is no version for Mac yet.

## Run it from the code

1. Install [Node.js](https://nodejs.org/) 22.12 or newer, [Python 3.12](https://www.python.org/downloads/) and its
   [`setuptools`](https://pypi.org/project/setuptools/) package.
2. On Windows, install [Visual Studio](https://visualstudio.microsoft.com/downloads/) with "Desktop development with C++".
   On Debian or Ubuntu:
   `sudo apt-get install build-essential pkg-config libfontconfig1-dev libudev-dev libusb-1.0-0-dev`
3. Run `npm install`, then `npm start`.

`npm start` uses the same songs and settings as an installed copy, and stops whatever is using port 3000.

To make a new version for everybody, see [how to make a release](docs/RELEASE.md).

## Credit and license

FreeShow is made by ChurchApps. If it helps you, you can [support them](https://churchapps.org/partner).

Like FreeShow, this app is free software under the [GNU GPL 3.0](LICENSE).
