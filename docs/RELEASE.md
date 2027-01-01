# How to make a release

A release has the installers for Windows and Linux. Merging a change never makes a release by itself.

## 1. Choose the version

| You want | Version | Example |
| --- | --- | --- |
| A test version (beta, "Pre-release" on GitHub) | ends with `-beta.` and a number | `1.7.0-beta.2` |
| The normal version for everybody | only the three numbers | `1.7.0` |

Each version must be higher than the last one: `1.7.0-beta.1`, then `1.7.0-beta.2`, then `1.7.0`, then `1.7.1`.

## 2. Start it

Merge everything that must be in it first. Then use one of these:

- **Ask the AI:** "release 1.7.0-beta.2". It runs the tests first.
- **On GitHub:** open [Actions, Release](https://github.com/eydamson-dev/cjcrsg-presenter/actions/workflows/release.yml), press
  "Run workflow", keep the branch on `main`, type the version and press the green button. This does not run the tests.
- **On your computer,** in the project folder. It runs the tests first:

  ```bash
  git switch main
  git pull
  npm run release:tag -- 1.7.0-beta.2
  ```

Do not use "Draft a new release" on GitHub: the installers are not added to it.

## 3. Wait for the installers

GitHub builds them in about 10 minutes. See how far it is under
[Actions](https://github.com/eydamson-dev/cjcrsg-presenter/actions/workflows/release.yml). If one of them fails, open it and press
"Re-run failed jobs".

## 4. Publish it

1. Open [Releases](https://github.com/eydamson-dev/cjcrsg-presenter/releases). The new one says "Draft", and only you can see it.
2. Press the pencil and write what is new. The app shows this text in its update window, so always fill it in (the AI writes it when
   you ask it for the release). Use short lines that start with `- `, without titles or bold: the window shows plain text.
3. For a test version, "Set as a pre-release" must be on.
4. Press "Publish release".

Now everybody can download it, and the install lines in the [README](../README.md#install) find it.

## Who gets it

With automatic updates on, a computer with a normal version gets only normal versions. A computer with a test version gets the next
test version too, and later the normal one.
