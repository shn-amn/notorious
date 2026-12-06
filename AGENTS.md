# AGENTS.md

## Repo state
- `SPEC.md` is the authoritative description of the desired behavior. Read it before implementing and do not contradict it.
- `PLAN.md` records the resolved design decisions (density/probability model, timing, placement, rendering, config, etc.). Read it before designing; keep it in sync as decisions change.
- Stack: plain HTML/CSS/JS, no framework or build step. The only tooling is a dev-only zero-dependency Node script. No git repo yet.

## Layout
- `index.html` — the document (dynamic wallpaper + screensaver). Self-contained; the `CONFIG` object at the top of its script is the only thing you normally edit.
- `emoji-reference.html` — generated browsable list of every renderable emoji (name + code point); click a glyph to copy it.
- `data/` — vendored CLDR annotations + `emoji-test.txt`, plus generated `emoji.json`.
- `tools/build-reference.mjs` — dev-only generator.
- `SPEC.md`, `PLAN.md` — spec and design notes.

## Commands
- Regenerate the reference page + `data/emoji.json` after changing the emoji data:
  `node tools/build-reference.mjs` (override the font with `--font <path>` or `NOTO_EMOJI_FONT`).
- Preview the document: open `index.html` directly in a browser.

## Font (easy to get wrong)
- The document uses the **installed** "Noto Emoji" variable font at `font-weight: 600` (semibold). It is *not* bundled, so it renders only where that font is installed (i.e. this Mac).
- The generator reads the font file at `~/Library/Fonts/NotoEmoji-VariableFont_wght.ttf` by default and parses its cmap directly (no font libraries).
- `U+FE0F` makes the browser fall back to the system **colour** emoji font. Store/display base codepoints only (the app also strips `U+FE0F`); `font-variant-emoji: text` does not help.

## Rendering gotchas (WebKit)
- Plash and WebViewScreenSaver run WebKit. Fade-in forces a style flush (`void el.offsetWidth`) after insertion before flipping opacity, because WebKit coalesces an append + immediate style change into one frame and skips the transition. Fade-out is applied to an already-painted element and needs no flush.

## Constraints easy to get wrong
- Emojis are Noto **monochrome**, not color.
- Emojis must **never overlap**; new ones appear where existing density is lowest.
- Appear/disappear probabilities depend on local density. "Stable density" is the configurable point where appear probability == disappear probability; sparse regions settle at it, so average fill runs a bit higher.
- Configurable: emoji list (duplicates raise that emoji's probability), size and tilt bounds, background colour, multiple foreground colours (duplicates allowed), fade speed, and event frequency.
- Size/tilt/speed/frequency distributions sit between normal and uniform (beta-like), not plain uniform or gaussian.
- Start from a blank background and let emojis appear slowly, one by one.

## Deployment (macOS)
- **Screensaver = WebViewScreenSaver.** Installed at `~/Library/Screen Savers/WebViewScreenSaver.saver` (v2.5, adhoc-signed). The Homebrew cask is disabled by Gatekeeper, so install from the GitHub release and `xattr -dr com.apple.quarantine` the `.saver`.
- macOS 26 Tahoe UI: there is **no separate Screen Saver pane**; it's a modal behind System Settings → **Wallpaper** → **Screen Saver…**. Third-party savers appear in an **"Others"** group at the *end* of the list, so scroll all the way. After (re)installing a saver, run `killall legacyScreenSaver ScreenSaverEngine` and reopen System Settings, or it won't re-scan. On Tahoe the Options button may also do nothing — close and reopen System Settings.
- WVSS reads its address list via `ScreenSaverDefaults` for module name `WebViewScreenSaver`, stored in the ScreenSaver.Engine container's `ByHost` plist as `kScreenSaverURLList` = array of `{kScreenSaverURL, kScreenSaverTime}`. `kScreenSaverTime = -1` means stay forever. The address must be an absolute path outside Desktop/Documents/Downloads.
- **Wallpaper = Plash.** Sandboxed, so it loads a local **folder** containing `index.html` (pick the folder in "Add Website…"), not a file URL. Our repo root works as-is.
- Both load `index.html` directly; no web server.
- WKWebView in the screensaver host can report `document.visibilityState === 'hidden'`, which pauses CSS transitions/rAF. WVSS does **not** spoof visibility (unlike the workaround in ytyng.com's macOS 26 WebView-saver post). Watch for a frozen/static screensaver; the fix is to spoof `Document.prototype.hidden`/`visibilityState` to visible in `index.html`.

## Unknowns to resolve, not assume
- Plash's exact "add local folder" UI wording may differ by version; the sandboxed-folder behaviour is the confirmed constraint.
