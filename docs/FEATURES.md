# What is different from FreeShow

CJCRSG Presenter is made from [FreeShow](https://github.com/ChurchApps/FreeShow) by ChurchApps. This list has what we added
or changed for our church, for the README and a future website. It is made from the merged pull requests; the number
after each part says which. The songs and names in the pictures are examples.

Add a line here when a change people can see is merged.

## Start and services

- Type a name and press "Create service". The name is filled in with the next Sunday that has no service yet. ([#3], [#4])
- "New service" is one press. ([#4])
- "Add to service" is one button for songs, presentations, files from the computer (many at once) and pasted YouTube, Vimeo
  or website links. ([#4], [#8])
- "New song" and "New presentation" open the editor at once, with no window to fill in. ([#8])
- Songs, presentations, media, audio and overlays have a plus button that adds them to the service. Scripture has "Add to
  service". ([#3], [#4])

![Start screen](features/start.png)

## Edit and present on one screen

- The middle is for editing and the right side is for showing. ([#3])
- A change shows on the screen at once when what you edit is on it. Opening or selecting something never changes the screen. ([#3], [#4])
- "On screen now" shows a live picture of each output, with Back, Next and Clear always in view. ([#4])
- When more than one thing is on the screen, each is listed by name and can be taken off alone. ([#4])
- Pictures, videos, websites, overlays and cameras have one clear "Show on screen" button. ([#4])
- Two layouts, switched with one button. The second gives the words or slides their own column. ([#4])

![A song on the screen](features/song.png)

## Songs

- Type or paste the words on one free page. An empty line starts a new slide. ([#3])
- A part that is sung more than once is written once. "Change song order" moves, removes and repeats parts. ([#3])
- Click the words to show them. Short tags such as V1 and C1 mark the parts. ([#3], [#4])
- Find, Clean up, and a choice of how many lines are on a slide. ([#3])
- "Search lyrics online" finds a song by its title. You read the words first, then use them. It is also in the library search,
  where it makes the song for you. ([#14], [#15])

## Songs and presentations

- "Songs" and "Presentations" are two tabs at the bottom, each with its own categories and counts. ([#15])
- Each has its own button, "New song" or "New presentation". ([#15])
- "This is a song" or "This is a presentation" in the right-click menu moves an item that is in the wrong tab. ([#15])

## Presentations and slides

- Add text, pictures and timers with one press. ([#3])
- Picking a slide to edit never puts it on the screen. ([#3])
- Font, size, color, alignment and letter case are together above the slide. Text colors come with suggestions that are easy to
  read on the background. ([#3])
- Auto size, spacing, lines, lists, outline, shadow and more are in the same place, for songs and scripture too. ([#7])

![A presentation](features/presentation.png)

## Backgrounds

- Drag a picture, video or color from the Media tab onto a song, and the whole song has it. Right-click does the same. ([#19])
- YouTube, websites, online pictures, cameras and screens work too, with a right-click. ([#19])
- In a presentation, tick the slides that get the background, or choose all slides. ([#19])
- One choice gives all scripture the same background: new ones and those in the open service. ([#19])
- A click in the Media tab only selects. The play button shows it on the screen. ([#19])

## Bible

- The Bible has a page of its own at the top, with whole verses to read. ([#20])
- Type "John 3 16", "John 3:16-20" or words from a verse in one search. A spelling mistake like "jhon 3" is fine. ([#20])
- Put a star on the Bibles you use. They stay in a row, and all others are one press away, by language. ([#20])
- Pick verses with Ctrl and show them together. Too many for one screen are split, and Next shows the rest. ([#20])
- Next and Back go on to the verse after or before, also into the next chapter. ([#20])

![The Bible page](features/bible.png)

- Ask an AI in your own words, like "the short man who climbed a tree". The verses come from your own Bible. ([#21])
- Paste sermon notes and get all their verses at once, or ask for verses that fit the songs of the service. ([#21])
- Connect your own AI: Claude, ChatGPT, Gemini, OpenCode, Ollama or another one. The key stays on this computer. ([#21])

![The AI chat beside the Bible](features/bible-ai.png)

## Search

- One search field that is always open. ([#8])
- It looks in songs, presentations, media, audio and overlays at the same time, and can look for the word in the Bible. ([#8])
- It also finds files in folders inside your media and audio folders. ([#10])
- It also finds your favorites, sound effects and playlists. ([#12])
- A last line looks for the word in online pictures. ([#12])
- Opening a result changes nothing on the screen. ([#8])

![Search in everything](features/search.png)

## Easier to use

- Plain words: Present, Songs, Presentations and Service, in place of Show, Shows and Project. ([#3], [#15])
- Fewer tabs. Templates, Calendar and Functions are behind "More…", and Settings lists the common pages first. ([#3], [#4])
- Empty tabs say what they are for and have the button that fills them. ([#4])
- More room for the editor, and it also works in small windows. ([#4])

## Our own app

- Our name, logo and blue colors. ([#1])
- A light and dark switch at the top. ([#1])
- No usage statistics are sent. ([#1])
- Its own settings and data, separate from an installed FreeShow. ([#1])

![Light colors](features/light.png)

## From FreeShow

These come from FreeShow and were kept: more than one output, stage display, phone remote, OBS, NDI, streaming, MIDI,
cameras, templates, imports from other programs, and cloud services.

[#1]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/1
[#3]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/3
[#4]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/4
[#7]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/7
[#8]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/8
[#10]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/10
[#12]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/12
[#14]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/14
[#15]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/15
[#19]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/19
[#20]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/20
[#21]: https://github.com/eydamson-dev/cjcrsg-presenter/pull/21
