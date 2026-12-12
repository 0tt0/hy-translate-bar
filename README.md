# Hy Translate Bar

**English** · [简体中文](README.zh-CN.md)

Translation in your menu bar, with nothing to configure.

Hy Translate (黑燕翻译) is a menu bar dashboard for [Metrix.Bar](https://metrix.bar) that translates selected text, screenshots and typed text with the Tencent Hunyuan translation service — no API key, no account, no model to pick.

<img src="docs/screenshot.webp" width="520" alt="The panel: target language and style, input box, streaming result and recent history">

## Install

Needs **Metrix.Bar 0.4.1 or newer**. Open one of these, then open the downloaded file — Metrix.Bar imports `.bar` dashboards directly.

- [`hy-translate.bar`](https://cdn.jsdelivr.net/gh/0tt0/hy-translate-bar@v0.1.1/hy-translate.bar)

Or paste this into your browser's address bar to import straight from the CDN:

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fhy-translate-bar%40v0.1.1%2Fhy-translate.bar&sha256=05200d558cdaadba1a0efe61613a450ca7351d2aad3f153b9f283a959c7b3781
```

GitHub strips custom schemes from rendered Markdown, so that link is copyable text rather than a clickable anchor. You can also drag `hy-translate.bar` from this repository onto Metrix.Bar.

There is nothing to sign in to and nothing to configure. On first use the dashboard signs in to the translation service anonymously, by itself.

## What you get

**Translate without opening the panel**
- Select text in any app, then pick **Translate** (or **Look up** for a single word) on the selection bar. The result appears in a popover next to the selection, with pin, copy, retry and stop.
- Enable **Translate with Hy Translate** under Share Actions to send one text item or image from the system share menu. Image OCR runs locally on macOS. Only the text goes to the translation service.
- Set an optional global shortcut: it translates the current selection and opens the popover, or opens the panel when nothing is selected.

**A panel for typing, pasting and dropping**
- `Cmd/Ctrl+Enter` to translate, streaming output, plus the detected language, character count and elapsed time.
- Drop an image on the panel (or the menu bar icon), paste one, or crop a screen region — the text is recognized and translated.

**Word lookups** — pronunciation (click the speaker to hear it), part of speech, senses, a context match and bilingual examples, filled in as the answer streams.

**Translate your way** — 38 languages plus Auto, and 9 styles: default, academic, casual, popular science, business, news, promotional, novel and legal.

**Recent history** — the last 20 translations, one click to restore (its language and style come back with it), and a confirmed clear.

**Fits the host** — light and dark themes from Metrix.Bar, and a flat panel surface.

<img src="docs/screenshot-word.webp" width="520" alt="A word lookup: pronunciation, senses and a bilingual example">

<img src="docs/screenshot-popover.webp" width="520" alt="The selection popover next to the selected text">

## Using it

In the panel: `Cmd/Ctrl+Enter` translates, `Cmd/Ctrl+R` retries, `Cmd/Ctrl+C` copies the result, `Esc` clears the input.

Target language and style can be changed in the panel or in Metrix.Bar settings. A change made in the panel lasts for the session and overrides the setting.

The global shortcut is set in Metrix.Bar settings. Reading the current selection from it additionally needs the **Selected text** privacy switch.

## Privacy

- **The service is anonymous.** The dashboard signs in by itself and keeps that session **in memory only**; restarting the app or reloading the dashboard simply signs in again.
- **Your text goes to one place.** Everything you translate is sent to the Tencent Hunyuan translation service. Nothing else is collected, and there is no analytics or telemetry.
- **Pronunciation is the exception.** Clicking the speaker sends that single word to the public [Youdao](https://dict.youdao.com) dictionary audio endpoint to fetch its MP3.
- **Screenshot OCR runs locally** (macOS Vision). The image is not uploaded; only the recognized text is translated.

## Good to know

- One request carries up to **10,000 characters**; longer text is split on blank lines and translated in order. Selection actions accept up to **8,000**.
- Screenshot OCR is **macOS only**. Selection actions are unavailable on Linux Wayland — a host limitation, not a setting.
- The dashboard language follows your Metrix.Bar display language (Chinese for `zh*`, English otherwise). It is captured when the dashboard starts, so reload the dashboard after switching languages.
- This is an **unofficial** client of the Tencent Hunyuan translation service. Availability, rate limits and translation quality are whatever that service provides, and it is not affiliated with or endorsed by Tencent. Verify important translations.
- When a request fails the panel says why and offers Retry; if the session expired it is renewed and the request repeated once, by itself.

## Credits & license

- The upstream contract (anonymous sign-in, headers, scenes, styles, SSE shape) was learned from [cdredfox/magpie-hy-translate](https://github.com/cdredfox/magpie-hy-translate) (MIT). This dashboard is an independent implementation; no code was copied.
- Icons come from [Remix Icon](https://remixicon.com) via Iconify (Apache-2.0); the menu bar glyph is `ri:translate`.
- Not affiliated with Tencent. "Tencent" and "Hunyuan" are trademarks of their owner, used only to identify the service.
- Building from source, the architecture and the host quirks we work around are documented in [AGENTS.md](AGENTS.md).

[Apache-2.0](LICENSE).
