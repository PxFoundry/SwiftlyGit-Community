# SwiftlyGit Community

Editor color themes made by people who use [SwiftlyGit](https://swiftlygit.app), a Git client for iPhone, iPad, and Mac. Every theme here is free for anyone to use, change, and share.

## Installing themes from SwiftlyGit

Open Settings, then Editor, then Theme, then Community Themes. Pick a theme to preview it, then install it. On the Mac, use Manage Themes in the Editor tab of the Settings window. An installed theme is yours to use like any other, and it syncs with your other devices.

## Sharing a theme from the app

Make a theme in the Theme Editor, then choose Share with the Community. SwiftlyGit opens a pull request for you, and it is reviewed before it is added.

- You need to be signed in to GitHub in SwiftlyGit. No extra permissions are asked for.
- You can have at most three themes waiting for review at once.
- Your GitHub name is shown as the theme's author.

## Submitting by hand

Add your theme as `themes/<name>.swiftlytheme` and open a pull request. The file name is the theme's name in lowercase, with letters and digits separated by single dashes, so "Midnight Harbor" is `midnight-harbor.swiftlytheme`. A check runs on every pull request and tells you what to fix: it turns down a name that is a built-in theme's (like "Atom One Dark") or that contains a word on the blocked list, and a theme that is a symbolic link instead of a file.

**Opening a pull request means you agree to release your theme under CC0 1.0 (public domain).**

A theme file is a small JSON file:

```json
{
  "format": 1,
  "id": "6F1C2A4B-1111-4222-8333-944455556666",
  "name": "Midnight Harbor",
  "author": "your-github-name",
  "background": "#1E2230",
  "foreground": "#D8DEE9",
  "scopes": {
    "keyword": { "color": "#81A1C1", "bold": false },
    "comment": { "color": "#616E88", "italic": true }
  }
}
```

Colors are six-digit hex, like `#1E2230`. Each key under `scopes` is a highlight.js class name without the `hljs-` prefix (`keyword`, `string`, `comment`, and a dotted name such as `title.class_` for a compound class). A kind of code that isn't listed is drawn as plain text. The easiest way to get a valid file is to export one from SwiftlyGit's Theme Editor.

## Review guidelines

- Text is easy to read against the background.
- The name is original: not another theme's name (the themes SwiftlyGit comes with included), and not a trademark.
- Nothing offensive in the name.

## License

Every theme in this repository is released under [CC0 1.0 Universal](LICENSE): no rights reserved.
