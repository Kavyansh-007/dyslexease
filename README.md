# DyslexEase

A privacy-first Chrome extension that makes web pages easier to read for people with dyslexia.

DyslexEase changes the typography and spacing of any webpage you visit, so text is easier to follow. Everything runs on your device. There are no accounts, no analytics, and no external servers.

![DyslexEase popup](screenshots/popup.png)

## Before and after

| Before | After |
|--------|-------|
| ![Before](screenshots/before.png) | ![After](screenshots/after.png) |

## Features

- **Dyslexia-friendly font:** switches page text to OpenDyslexic, a typeface with heavy bottoms and distinct letter shapes that help prevent letter flipping.
- **Wider spacing:** increases letter spacing, word spacing, and line height to reduce visual crowding.
- **Background tints:** replaces harsh white backgrounds with soft cream, yellow, or blue overlays.
- **Bionic reading:** bolds the first part of each word to give the eye a visual anchor point. This is an optional aid, and research on its benefits is mixed.
- **Live updates:** changes apply to the open page immediately, and settings are saved across sessions.

## Installation

DyslexEase is not yet on the Chrome Web Store, so you load it manually.

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `dyslexease` folder (the one containing `manifest.json`).
5. Pin the extension from the puzzle-piece menu in the toolbar.

To use the dyslexia-friendly font, download `OpenDyslexic-Regular.woff2` from the [OpenDyslexic project](https://opendyslexic.org) and place it in the `fonts/` folder. The file is licensed under the SIL Open Font License. Without it, the font switch falls back to Comic Sans or Arial.

## How it works

DyslexEase has two parts that communicate through Chrome's messaging system:

- **Popup (`popup.html`, `popup.js`):** shows the controls, saves settings to `chrome.storage.sync`, and sends a `DX_APPLY` message to the active tab.
- **Content script (`content.js`):** runs on web pages, receives the message, and applies the styles. It loads saved settings when a page opens and listens for changes made in other tabs.

Bionic reading uses a `TreeWalker` to find text nodes and rebuilds them with `createElement`, `textContent`, and `DocumentFragment`. A `MutationObserver` processes content that a page adds after it loads, such as in single-page apps. When bionic reading is turned off, the original text is restored.

## Security and privacy

- **No `innerHTML` on page content.** All DOM changes use safe DOM APIs.
- **Whitelisted settings.** Every setting is validated before use, and tint colours come from a fixed list. No arbitrary CSS or script is injected.
- **Sender verification.** The content script accepts messages only from its own extension.
- **Minimal permissions.** The extension requests only `storage`. It cannot read your browsing history.
- **No network requests.** The extension loads nothing from the internet and sends no data anywhere.
- **Isolated execution.** The content script runs in Chrome's isolated world, so page scripts cannot access its logic.

## Project structure

```
dyslexease/
├── manifest.json     # Extension configuration and permissions
├── content.js        # Applies styles, tint overlay, and bionic reading on pages
├── popup.html        # Popup interface
├── popup.css         # Popup styling
├── popup.js          # Popup logic, saving, and messaging
├── screenshots/      # Images used in this README
└── fonts/
    └── OpenDyslexic-Regular.woff2   # Optional, see Installation
```

## Design decisions

- **No build tools.** The project uses plain HTML, CSS, and JavaScript so anyone can load it directly without installing Node.js or running a bundler.
- **Overlay for tints.** The tint is a fixed, click-through layer with multiply blending. This changes the look without rewriting the site's own styles.
- **Debounced observer.** Page changes are batched before processing, and the observer pauses during the extension's own edits to avoid feedback loops.

## Known limitations

- Settings apply after the page loads, so there can be a brief moment before the styles take effect.
- Chrome does not allow extensions to run on internal pages such as `chrome://` or the Chrome Web Store.
- Bionic reading may not suit every reader. It is an optional setting.

## Roadmap

- Add the extension icon.
- Apply styles earlier in the page load to reduce the delay.
- Add unit tests for the bionic and sanitize logic.
- Publish to the Chrome Web Store.

## License

Released under the [MIT License](LICENSE).

## Acknowledgements

- [OpenDyslexic](https://opendyslexic.org) by Abelardo Gonzalez, licensed under the SIL Open Font License.
