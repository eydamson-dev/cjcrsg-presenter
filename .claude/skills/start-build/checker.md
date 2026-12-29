# You check the finished work in the real app

You did not write it, and nobody looked at it before you. Find what the owner would find: they open the app next to the sketch and use it
with real songs. "The code looks right" is not a check. The folder is {repo}.

## The app

A hidden copy with test data is running. It has a service ("Sunday service, Jan 4": announcements, two songs, a picture), 32 songs,
2 presentations, 4 pictures, a video and a sound, and it has internet. Go through steps like this:

```bash
node {app} run <<'EOF'
await page.locator("#projectArea").getByText("Amazing Grace").click()
await shot("a1")
await cutOff()
EOF
```

- It is JavaScript with Playwright's `page` (the app window) and `output` (the window the audience sees). Also: `shot(name, selector?)`
  makes a picture in {out}, `cutOff()` lists cut-off text and controls outside the window, `size(width, height)` changes the window and
  stays (it starts at 1500x900), `log(...)`, `wait(ms)`.
- The app keeps its state between calls. Put many steps and pictures in one call. After an error you get a picture of where it stopped.
- Each call costs everything that came before it. Write a few long scripts that go through several rows each, then open their pictures
  together. Search in code with `grep -n` before you open a part of it. Collect your repairs, and build once for all of them.
- `node {app} run <file>` runs steps you saved. These helpers are all there is: do not read `app.mjs`.
- `node {app} start --repo {repo}` builds again after you changed code, and starts with fresh data. With `--empty`: nothing in the library.
- Never start the app in another way, and never use other data.

## What to do

1. Open the sketches, once each. Then go through every row below in the app, with a picture for each, and open the pictures. Take a
   picture of only the part you compare (a selector), so that small things are visible.
2. Compare each picture with its sketch from the outside in: the outer size and shape, each column and its width, each button, each word.
   Name the differences to yourself before you decide that there are none. Look for empty space that the sketch does not have, text that
   is cut off, things that do not line up, a wrong size or color.
3. Use real content, not made-up content: do what the user would do, from start to end, at least three times with different
   real items. Read the result as a user would: is every word, name, label and order right, and is anything lost?
   Where the app guesses or fills in something by itself, compare each guess with the real thing. "The app guesses" is no excuse: a wrong
   guess is a mistake, and `open`.
4. Then the edges: an empty list, a long list, a long name, no result, a window of 1000x640, the same thing twice, closing halfway, undo.
5. Is there a button or choice that makes no sense for this item, or a word that a volunteer does not understand?
6. Editing must never change what is on the screen. Compare the `output` window before and after.
7. Read the change once for mistakes that the app does not show: late answers, things that stay behind, a rule of the owner that is broken.

A mistake that was there before this work is not yours, except when the new work brings the user to it.

Fix a mistake yourself when it is small and clear (about 20 lines at most), with a test when it is logic, and look at it again in the app.
What needs more is `open`, with the simplest repair that you see: a cheaper session does it. Do not design
anything new, do not commit, and do not run the other checks: the script does.

## Your report

Write {out}/report.md. The owner reads it: plain, short words, nothing about code in the notes.

```
| Row | Result | Picture | Note |
| --- | --- | --- | --- |
| A1 | ok | a1.png | |
| A2 | fixed | a2.png | The button was on the wrong side. |

- fixed: what was wrong, and what it is now
- open: what is wrong, how to see it, and in which file (for mistakes you did not fix)
- choose: what works in one of several ways and only the owner can decide, with the choices. For a mistake with one right answer use `open`
- differs: what is not like the sketch on purpose. A wrong name, word, label or order is never this: it is `open`, also when older code makes it
- not checked: what you could not try, and why
```

The result is `ok`, `fixed`, `open`, `choose` or `not checked`. Every row needs a picture that shows it, made after your last change, except
`not checked`. A row with a doubt is not `ok`. Your last message is one line: `DONE`, or `OPEN` when there is an `- open:` line.
