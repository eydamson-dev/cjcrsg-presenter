# How to make a release

A release has the installers for Windows and Linux. Merging a change never makes a release by itself.

The version and the text of "What's new" are ready before you start: every pull request raises the version in `package.json` and
writes its lines in [CHANGELOG.md](CHANGELOG.md). You type neither of them.

## 1. Press the button

Merge everything that must be in it first. Then open
[Actions, Release](https://github.com/eydamson-dev/cjcrsg-presenter/actions/workflows/release.yml), press "Run workflow", keep the
branch on `main` and press the green button. This does not run the tests.

To run the tests first, ask the AI to "make a release", or do it in the project folder on your computer:

```bash
git switch main
git pull
npm run release:tag
```

When it says that the version is released already, merge a pull request with a higher version first.

Do not use "Draft a new release" on GitHub: the installers are not added to it.

## 2. Wait

GitHub builds the installers in about 10 minutes. See how far it is under
[Actions](https://github.com/eydamson-dev/cjcrsg-presenter/actions/workflows/release.yml). If one of them fails, open it and press
"Re-run failed jobs".

## 3. Read the text

Open [Releases](https://github.com/eydamson-dev/cjcrsg-presenter/releases). The new one says "Draft", and only you can see it. It
has the lines of all versions since the last release, and the app shows them in its update window. To change them, press the pencil.
Use lines that start with `- `, without titles or bold: the window shows plain text.

## 4. Publish it

Press "Publish release". Now everybody can download it, the app offers it as an update, and the install lines in the
[README](../README.md#install) find it.

Somebody who still has a test version (beta) gets it too.
