# Accepted sketches

How the app should look and read, agreed with the owner on 2026-12-25. These are drawings, not screenshots of finished
work. The songs and announcements in them are made up.

In most pictures the left side is the app before the change (or an earlier sketch) and the right side is what was
accepted.

## Words

| Before | Now |
| --- | --- |
| Show (the screen) | Present |
| Shows (the tab at the bottom) | Library (now "Songs" and "Presentations", see below) |
| Project | Service |
| A show | A song or a presentation |

Only the words people read change. The code and the `.show` files keep their names, so changes from FreeShow can still
be merged.

## Steps

1. The new words, and the New window: [3](3-new-window.png), [5](5-new-presentation.png). Song opens the
   lyrics editor on the main screen; an earlier sketch with a pop-up lyrics form was dropped.
2. Edit and present on one screen: [6](6-song-edit-and-present.png), [7](7-slide-size.png),
   [8](8-presentation-edit-and-present.png), [9](9-font-and-color.png)
3. The plus button in the library and the start screen: [1](1-start-screen.png), [2](2-service-and-library.png)
4. No Edit tab. Songs and presentations are edited on the Present page. Overlays, templates, scenes, effects, media,
   audio and cameras keep their editor: it opens with Edit on the item, and "Go back" returns to the page before.

## Rules for the edit and present screen

- The middle is for editing. A change shows on the screen at once, on every page (changed 2026-12-31). The right side is for showing.
- Lyrics are one free page to type in. An empty line starts a new slide.
- The controls are buttons that need one press. Only the font is a dropdown list.
- Text color is a palette, with a few suggestions that are easy to read on the background of the slide.
- The right side has a size control for the slides and the words.

Picture 6 still shows dropdowns above the lyrics. Pictures 8 and 9 replace those controls.

## Panel on the right (accepted by the owner 2026-12-26)

- The main screen is a large picture as wide as the panel. The other outputs are small, four in a row, below it. From six outputs, the last place is "+3 more", which shows them all.
- Back, Next and Clear are in one row below the pictures, and always in view.
- The picture gets smaller in a low window, so some words always fit. When there is no room at all, the panel has the earlier small layout.
- Songs: no column for "Verse 1" and "Chorus". The first line of each part has a short tag at its end (V1, C1, PC), and pointing at it shows the full name.
- Only what is on the screen is marked, in red. The next line or slide has no box and no "Next" word.
- A second layout: the words or slides have their own column, and the outputs are on the far right with Back, Next and Clear under them. "Layout" in the bar above the outputs switches between the two, and the choice is remembered. (Now a switch with two icons, see "The fix list of the demo".) Pictures and videos keep the first layout, as they only have one button. The outputs stay pictures, and the service list never folds away.
- Skipped by the owner: names on the top buttons, opening the first item with the service, and song buttons for a clock overlay.

## Edit tools in the center editor (accepted by the owner 2026-12-27)

[10](10-edit-tools-lyrics.png), [11](11-edit-tools-button-open.png), [12](12-edit-tools-scripture.png),
[13](13-edit-tools-slides.png)

- FreeShow's edit tools are in the center, with the other controls above the slide or the words. Not on the right: the
  owner did not like them apart from the editor.
- One row of buttons under the text controls: Auto size, Spacing, Lines, List, Outline, Shadow and "More…" (Chords,
  Scrolling, Special, CSS). Each opens a small window below it.
  (Auto size is now three buttons after Style, see "The fix list of the demo".)
- Slides and scripture have the tabs Text, Item, Slide and Filters above the controls. Songs have the tabs "Words" and
  "Background" (see "The Background tab"). Under "Words" are only text tools, and a change is for the whole song.
  (The tabs Text, Item, Slide and Filters and the name "Words" are replaced by "New tools".)
- No control is shown twice.

## New buttons and search field (accepted by the owner 2026-12-27)

[14](14-new-buttons-start.png), [15](15-new-buttons-add-to-service.png), [16](16-search-no-match.png),
[17](17-library-empty.png), [18](18-search-field.png), [19](19-search-also-found.png),
[20](20-start-without-quick-search.png)

- "New song" and "New presentation" are two buttons on the start screen and in "Add to service". A press opens the
  editor at once, with no window. Ctrl+N still asks which one.
  (In "Add to service" they are replaced by "Song" and "Presentation", see "Simpler Add to service".)
- The library keeps one "New" button. When it is empty, or a search finds nothing, the two buttons are in the middle and
  "New" is hidden. After a search, the typed words are the name.
- The search field is always open, right after the tabs, also when the library is closed.
- The open tab's results come first. "Also found" below lists all the results of the other tabs, with the Bible as the
  last line. Pressing one opens it in the middle and changes nothing on the screen.
- The start screen has no "Quick search" button (20 is newer than 14). Ctrl+G still opens it.

## More items in the search (accepted by the owner 2026-12-27, built 2026-12-27)

[21](21-search-more-items.png)

- "Also found" also has favorites, sound effects and playlists, in the Media and Audio groups. No file is listed twice.
- Pressing a playlist opens it in the Audio tab, and no sound starts. A playlist has no plus button (21 still shows one).
- Pressing a sound effect only opens it in the middle. No sound starts.
- The last line looks for the word in online pictures, and goes online only when it is pressed. Pictures only, no videos.

## Search lyrics online (accepted by the owner 2026-12-27, built 2026-12-27)

[22](22-search-lyrics-link.png), [23](23-search-lyrics-window.png), [24](24-search-lyrics-library.png)

- The link "Search lyrics online" always works while a song is empty. It is hidden once there are words, also words that
  are only typed, so a search never replaces them.
- The window has the results, then the words of the pressed song, with "Back to results" and "Use these lyrics". Closing it
  changes nothing. A song still called "New song" gets the name of the result.
- The library search has the line `Look for "..." lyrics online`, before the Bible and the online pictures. It goes online only
  when it is pressed. The song is made only at "Use these lyrics".
- The search is one part, `components/lyricsSearch/`, that knows nothing about the page around it.

## Songs and Presentations tabs (accepted 2026-12-27)

Sketches: [25](25-songs-and-presentations-tabs.png) (tabs), [26](26-search-in-tabs.png) (search), [27](27-nothing-found.png) (nothing found), [28](28-move-to-songs.png) (right-click).

- "Songs" and "Presentations" replace the "Library" tab. Each has its own button, "New song" or "New presentation".
- The first tab after the update is Presentations, then the last used one.
- A category is for songs or for presentations. An old one with both becomes two with the same name, and an empty one goes to
  both tabs. The built-in "Songs" and "Presentations" categories are not listed: those items are in "All".
- Verse, chorus or bridge makes an unclear item a song. Everything else is a presentation.
- Items can only be put in a category of their own kind. "This is a song" and "This is a presentation", under "Duplicate", are to fix
  mistakes: the item is then in "All" of the other tab. (Renamed after the demo of 2026-12-27; sketch 28 has the old words.)
- That option is hidden when the item is surely in the right tab: its kind was chosen and the words do not disagree. It shows
  when the kind was only guessed, or a presentation has verse, chorus or bridge parts.
- Search: "In Songs" or "In Presentations" first, then "Also found" with the other tab first. When nothing is found, only the
  New button of the tab. The lyrics line is only in Songs.

## Backgrounds from the Media tab (accepted 2026-12-30)

Sketches: [29](29-background-song-drag.png) and [30](30-background-song-right-click.png) (song), [31](31-background-presentation-drag.png) and [32](32-background-presentation-right-click.png) (presentation),
[33](33-background-scripture-right-click.png) (scripture), [34](34-background-colors.png) (colors).

- A background comes from the Media tab: drag it, or right-click it. Songs have the tabs "Words" and "Background" now.
  The only Background button is on the Bible page. ("Words" and the button are replaced by "New tools".)
- Song: always for the whole song. A song's own background wins over the one of its template.
- Presentation: a drag adds the picture to the slide. Right-click sets the background of the selected slides or of all slides.
  Slides that are not picked keep what they have.
- There are no tick boxes. Ctrl or Shift and click picks slides, only while the Media tab is open, and a border shows
  them. The open slide is always picked.
- Scripture: "Background for all scripture" is for new scripture and the open service. Older services stay as they are.
- A color can only be a background, so dragging one onto a presentation changes the background of the open slide.
- While the Media tab is open, the text tools of a presentation fold to their tabs. The "Add" buttons stay.
- A click in the Media tab only selects, for everything in it. The play button on the card shows it on the screen. (Not in the sketches.)
- A background dropped on the preview, or on the verse list beside it on the Bible page, is saved for what is on the
  screen: a song for the whole song, a presentation for only that slide, a Bible verse for all scripture. With nothing
  on the screen it is only shown, and nothing is saved. (Not in the sketches.)
- A background dropped on the text of the Bible page is saved for all scripture and does not change the screen. (Not in
  the sketches.)

## The Bible page (accepted 2026-12-30)

Sketches: [35](35-bible-page-starred-bibles.png) (the page and the Bibles, A was chosen, not B), [36](36-bible-verse-range.png) (John 3:16-20),
[37](37-bible-many-verses.png) (verses picked with Ctrl), [38](38-bible-one-search.png) (one search). In 37 and 38 the row of Bibles is an old idea.

- "Bible" is a page at the top, between Present and Stage. There is no Scripture tab at the bottom.
- The Bibles with a star are in a row, with short names. "All Bibles" has the rest, by language, with "Add a Bible" and "Show two together".
- A click in the middle selects a verse and never changes the screen. The right side, or Ctrl + Enter, shows it. (Now one list, see
  "One verse list and tools that fold".)
- One search: a place ("John 3 16", also "jhon 3") or words from the verse.
- Several verses are on one screen, each on its own line. When the letters would be too small, they are split and Next shows the rest.

Chosen by Claude, not by the owner: the smallest letters are three quarters of the size in the template (60 of 80), one long verse
stays whole, and Next and Back go through the verses only while the Bible page is open.

## The AI chat beside the Bible (accepted 2026-12-30)

Sketches: [39](39-bible-ai-chat.png) (the chat, and the chats of other services), [40](40-bible-sermon-notes.png) (sermon notes),
[41](41-connect-your-ai.png) (your key).

- "Ask AI" opens a chat beside the verses. Each service has its own chat, the others are behind the clock.
- The AI only names the place. The words always come from the Bible on this computer that is open.
- A click on a place opens it and never changes the screen. The plus button adds it to the service.
- Sermon notes: the places in the notes, words without a place, and suggestions. "Add all" adds them.
- One window connects Claude, ChatGPT, Gemini, OpenCode, Ollama or another AI. The key stays on this computer.

Chosen by Claude, not by the owner: chats are only on this computer, pasted notes are sent after "Find the verses" is pressed, "Add all" is
under every answer with two places or more, and OpenCode uses the Go plan first and says so when it has to use Zen.

## Proposals (built 2026-12-25, not accepted by the owner yet)

The owner asked for the app to be made easier while away. These are the choices made then, to be confirmed or changed.

- **Room to work.** Clicking an item in the service list, or making a new one, closes the library to its tabs. A tab opens it again, and it has a
  Close button. Opening something from the library keeps it open. An empty service opens the library.
- **One panel on the right.** The whole Present page has the same "On screen now" panel. With more than a slide on the
  screen, each thing is a button with its name that takes only that off.
- **One press to start.** "New service" makes a service named after the next Sunday. "Add to service" is a button with
  words. Media, audio and overlays have the same plus button as the library, and scripture has "Add to service".
- **All tabs at the bottom.** Templates, Calendar and Functions were behind "More…" until 2027-01-01. Owner: "i want you to just
  show all the tabs". Settings lists the common pages first and the others under "Advanced".
- **Same controls everywhere.** Overlays and templates with text have the text controls of the Present page above them.
  The older tools are behind "All editing tools".
- **Empty slides say what to do**, and the text controls wait until there is text.
- **One button to show it.** A picture, video, website, overlay or camera has "Show on screen" where a song has its words.
- **Bring things in from one place.** "Add to service" opens a file window for pictures, videos and sound, and takes a
  pasted YouTube, Vimeo or website link. The Media tab names its parts "Cameras, NDI, screens" and "YouTube, online".
  (The menu has five choices now, see "Simpler Add to service".)
- **Empty tabs say what they are for**, with the button that fills them.
- **Overlays change at once too (changed 2026-12-31).** An edited overlay that is live changes on the screen at once, the same as a slide.
- **Small windows.** Below 1150 px wide or 720 px high the controls lose their labels, and the side panels get narrower.

## The Background tab (accepted 2026-12-30)

Sketch: [42](42-background-tab.png). "New tools" replaces the name "Words", the place of the filters and the Bible page's
button.

- Tabs "Words" and "Background" above the song. All controls are always in view, in two rows: no small window and no
  "More tools".
- Below them a big picture with the words, and below that a row of 11 looks.
- "Auto" size is the setting of the output. A video also has Speed and Loop.
- In a presentation it is for the selected slides, in the Bible for all scripture.
- The Bible page has a "Background" button in the bar at the bottom, beside "Add to service". It shows the same controls
  in place of the verses, and a second press brings the verses back. (Chosen in words, without a sketch.)

Chosen by Claude, not by the owner: size and position are only for pictures and videos, Speed and Loop only for video
files; without a picture the tab has one button that opens the Media tab; a template shared by songs and scripture is left
alone for "all scripture", and the app says why; a changed style reaches a slide on the screen at once (changed 2026-12-31); a
color dropped on the preview shows the whole slide again, also other edits in it; the Bible page's button closes when
another chapter is opened.

## Bible book mode (accepted 2026-12-30)

Sketches: [43](43-bible-all-books.png) (nothing typed), [44](44-bible-typing-john.png) (typing).

- "/" or a press of a button starts it. "/" works from anywhere on the Bible page, but not while typing in another field.
- A few letters of a book are enough, also when they are not exact. Nothing typed shows all 66 books.
- Tab takes the first book, the arrow keys and Enter take another one, Escape closes.
- After a book is taken, chapter and verse are typed in the normal search.

Chosen by Claude, not by the owner: names from the other Bibles also work.

## The model in the AI chat (accepted 2026-12-30)

Sketches: [45](45-model-list.png) (the list), [46](46-model-think-longer.png) ("Think longer"),
[47](47-model-limit-message.png) (a model at its limit).

- The model is changed in the chat, with quick access to the AI settings.
- The list shows how fast each model answers and whether it can think longer. The words are "Fast" and "Think longer".
- Models that can not chat are left out.
- Free models are shown, also when they have reached their limit. The chat says what went wrong.
- Answers are faster by default, with the fast model and less thinking.

Chosen by Claude, not by the owner: "Fast" and "Think longer" are only for OpenCode's models, and other AIs have no
seconds until the app has measured them; the app shows the middle of its last 5 answers (before that, the times measured
on 2026-12-30), without sermon notes; the model and "Fast" or "Think longer" stay for all chats, and who had OpenCode
connected keeps their model.

## New tools (accepted 2026-12-30)

Sketches: [48](48-tools-common.png) (Common), [49](49-tools-two-items.png) (several items), [50](50-tools-slide.png) (Slide),
[51](51-tools-slide-background.png) (Background), [52](52-tools-picture.png) (picture), [53](53-tools-video.png) (video),
[54](54-tools-timer.png) (timer), [55](55-tools-picture-in-service.png) (a picture in the service),
[56](56-tools-add-other.png) (Add other), [57](57-bible-tools-text.png) (Bible page).

- "If i can just click and it works, and nothing is hidden": labels over visible controls, quick buttons first and finer controls
  after them. Songs, presentations, pictures, videos and the Bible share this layout.
- Tabs are small, of one width, at the left like folders. Filters are small pictures at the right side.
- Songs: Text, Background, Common. Text keeps all the tools in the same place, Background only moved the filters.
- Presentations: the selected item, Slide, Background, Common. The first tab has the name and tools of what is selected.
  Each tool is in one tab, and no tool is lost.
- Picture and video: one slider under the color buttons, and its Reset puts back only the picked one. A video has "Start and end".
- Timer: three named rows, the same as in Picture and Video. No size tool, the numbers fill the box. A change of a shared timer
  is for all slides with it, and the screen changes at once (changed 2026-12-31).
- Slide keeps Brightness, Change colors and Invert. Background keeps its sliders, and its Reset puts back only those.
  A picture dropped on the verses of the Bible page stays on the verses.
- Nothing or several items selected: their names and "Line up".
- "Add text", "Add picture", "Add timer" and "Add other" with tiles. A new slide has only an empty text.
- A picture or video in the service has Picture or Video, and Common. Its settings belong to the file.
- Bible page: the tabs Verses, Text and Background are at the top, above the Bibles. A click on a template is for all
  scripture and the verses in the open service. A verse on the screen changes at once (changed 2026-12-31).
- A website background shows a picture of the page in the slide pictures. The list of AI models opens at once and is
  refreshed behind it.
- The slides panel can be made bigger or smaller. Its flicker is not fixed yet.

Chosen by Claude, not by the owner: rarely used tools are in the window of "Edit…"; a value that is on no button is kept
and stands beside the label; several items of one kind change together; what was not drawn (clock, QR code, website,
camera, chart, table and the other items) uses the same rows.

## The fix list of the demo (accepted 2026-12-31)

The pictures are in the owner's vault, not in this repository.

- **Background on the Bible page.** A background dropped on the verses shows at once, as on the right panel: "when i drag a background on the scripture i want the bg to immdiately show, just like when i drag a bg on the right panel". With no verse on the screen it shows too ("Yes, show it"), also behind a song, and the song itself is not edited.
- **Tool bars apply at once.** "also when i change something from the tool bar it should immidiately apply". This is on every page, and typed words count too. It replaces the rule that the middle never changes the screen.
- **"On screen now" is never cut** beside a song name. In a narrow panel the song name goes on a second line.
- **Layout button.** It is the same as on the songs: a switch with two icons and no word, one size everywhere, one click. "just copy the layoutbutton behavior from the songs". The Bible page has it too. Not wanted: a word on the Layout button that shows only sometimes.
- **Templates the same everywhere.** One template button and one window, with the folders of the Templates tab. A template can be dragged. ("yes i accept")
- **Letter case in the editor.** Capitals and small letters (ABC, abc) show in the editor too, not only on the screen.
- **Slider on the slides strip.** The slider of the right panel is also on the strip. ("Yes, accept it")
- **Output button.** A click turns the output on or off. A right click opens a small menu. The default is the second monitor, and the output is on when the app opens. A click turns it off without a second question: "clikcing the button just turns it on or off, and i dont have to confirm again jsut to turn it off". The owner knows the risk: one wrong click in a service turns the screen off.
- **Auto size.** Three buttons, None, Shrink and Grow, right after Style, in place of the "Auto size" list: "instead of a drop down i want it to be just a press of a button", "put it after the styles". On songs, presentations and the Bible page.

Not wanted: a "turn off" button in the window, three choices for the output, an app that asks at the start.

Chosen by Claude, not by the owner: a change shows without a transition, and a playing video does not start again; while the outputs are locked, changes wait and show when they are unlocked; the output is switched on once for who already has the app, and who turns it off keeps it off; with one monitor only, nothing turns on by itself and a click opens "Choose monitor", which says that only one monitor is found; a monitor connected later is used at the next click and does not turn on by itself; when the church's monitor is unplugged while the output is on, the output turns off and never covers the app; a second click within 0.8 seconds does nothing; "Force outputs" and "Align with screen" leave the menu of the button, Ctrl + click still forces, and placing an output by hand stays in Settings; with more than one output, the button turns all of them on or off; "Choose monitor" is for the first output that is on a monitor; the template button of a song is the first one in the first row of its Text tab.

## Chapter buttons and PowerPoint (accepted 2026-12-31)

![Chapter buttons](47-bible-chapter-buttons.png)

- **Bigger chapter buttons on the Bible page.** "just change how the chapter looks its too small for mouse click". A switch with two icons and no word changes between four big buttons in a row and one list.
  Not wanted: anything that opens or folds ("i would like it to be just a click, no hiddend ui"), and a new layout of the whole page.

![Import](48-powerpoint-import.png)
![Before it starts](49-powerpoint-before-start.png)
![While it plays](50-powerpoint-playing.png)

- **Two ways to use a PowerPoint.** "Play as PowerPoint" and "Turn into presentation": "presentation is the term we use for the slides".
- **While it plays:** the slide of now, the next one and the notes. Not wanted: the layout with big notes and no picture of the current slide.
- **The screen for singers** is a layout that the owner makes on the Stage page: "so we can compose a stage out put for it".
- **Changes in PowerPoint show while it plays:** "i prefer even if not saving it wilol update". After a save is fine too, where that is not possible.

## Simpler "Add to service" (accepted 2026-12-31)

![The menu with five choices](58-add-to-service-five-choices.png)
![Import](59-add-to-service-import.png)
![Right-click](60-add-to-service-right-click.png)
![Bigger rows](61-service-list-bigger-rows.png)
![The window to pick a song](62-pick-a-song-window.png)
![Right-click makes a new one](63-right-click-new-song.png)
![Nothing found: look for the lyrics online](64-look-for-lyrics-online.png)

- **Five choices:** Song, Presentation, Bible verse, Import, Link. "i want it simpler fewer items but gets the job done."
- **Song and Presentation open a window** (62, picked in the demo): the list with a plus or a check on the left, the words on the
  right, and a small line "In the service" with thin dividers. It stays open while songs are added; the X or a click beside it
  closes it. Not wanted: a big "Add to service" button ("cloud scare the user that it will close"), a column for the service.
- **Nothing found in the window** (64): the same line as in the bottom panel, "so that the ui are seemless or have unity". It opens
  the lyrics window with the results. Only for songs. Not wanted: a link that only says "Search lyrics online".
- **Right-click** on an empty place in the service list (63): New song, New presentation, Bible verse, Import, Link. It replaces 60.
- **Import has no window of its own.** It opens the file window of the computer, for every kind of file. Only a PowerPoint asks a
  question. Dragging files onto the service list does the same.
- **"Link"**, not "YouTube or website": "instead of youtube just say link".
- **No "New section"** in both menus: "drop the "new section" item". Sections that are in a service already keep working.
- **Bigger rows in the service list:** column A of the last picture, 38 pixels high. Not wanted: B, 48 pixels.

Chosen by Claude, not by the owner: pressing a check takes the song out again; a presentation shows pictures of its slides in the
window; the last added is first in the line, at most 4 names; imported files go to the end
of the service, dropped files to the place where they are dropped; a thin line between the rows, and all names start at the same place;
"Placeholder" stays in service templates only.

## One verse list and tools that fold (accepted 2026-12-31)

![The Bible page with the tools open](65-bible-one-verse-list.png)
![The Bible page with the tools folded](66-bible-tools-folded.png)
![A presentation with the tools folded](67-presentation-tools-folded.png)

- **One list of verses:** "it seems redundant and confusing that there are 2 column of verses", "i want to remove the middle
  verses column and not the right panel verses". "i can still do multi select on the verses", "each will still show the verse rigth
  away", "existing functionality stays". The layout: "looks good to me".
- **Tools that fold:** "the tools panel should now be foldable for all pages", "hide on all pages" (one choice, and it is
  remembered), "when the tool panel is folded i like you to keep the tab design and which tab is selected".
- **The button:** "is it possible to add an icon on the hide show panel button?", then "A, sliders": the sliders at the left of
  the words, and a small arrow at the right.

Suggested by Claude and accepted ("Yes, all three"): the history opens in the middle, over the books; the tabs Text and Background
keep their example verse in the middle while the tools are open; with the AI chat open, the chat fills the middle and the arrows
to the chapter before and after are above the verses on the right.

Chosen by Claude, not by the owner: a click on a verse shows it and also selects it; one selected verse that is on the screen moves
along with Next and Back; the message when a Bible cannot be read, "Try again" and the copyright line are in the right list.

## The tools of a presentation for templates and overlays (accepted 2027-01-01)

![A template before and after, with the Text tab](68-template-tools-text.png)
![The Template tab and the Background tab](69-template-tools-template-background.png)
![The Common tab](70-template-tools-common.png)
![An overlay](71-overlay-tools.png)

- **Templates:** "when i edit a template, the tool panel is not available and it has as different tools set on it".
- **Overlays:** "Yes, overlays too". The tabs Text, Overlay and Common: "Looks right".

Chosen by Claude, not by the owner: an overlay has no Background tab, and its Overlay tab only has the row Items; "Always place empty
slide first" shows only after a first slide is chosen; the background color keeps the color field it had, with gradients and "None".

## The update window and simple releases (accepted 2027-01-01)

![The update window, before and after](72-update-window.png)
![Settings, Other, the Updates window](73-update-settings.png)

- **The update window:** "looks right, and i want a check for updates on the help menu which will trigger the check updates too."
  "Update now" downloads in the window, then "Restart now" or "Later, when I close the app".
- **Updates in Settings, Other:** the same window opens from Help, "Check for updates". One switch for new versions, one for
  downloading by itself, and "What's new".
- **Releases:** "when we trigger a build it will just look at the package.json and we dont manually put the version".

Chosen by Claude, told to the owner with the sketches: "Auto updates" becomes "Download new versions by itself", off as before,
and it still asks before a restart. When a download fails, the window says so and has "Try again". The switch for betas goes away.
A `.deb` or `.rpm` installation asks for the password. The changelog comes from `docs/CHANGELOG.md`.
