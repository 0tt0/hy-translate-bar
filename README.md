# Hy Translate Bar

**English** · [简体中文](README.zh-CN.md)

Translation in your menu bar, with nothing to configure.

Hy Translate (黑燕翻译) is a menu bar dashboard for [Metrix.Bar](https://metrix.bar) that translates selected text, screenshots and typed text with the Tencent Hunyuan translation service — no API key, account or model to fill in.

<img src="docs/screenshot.webp" width="520" alt="The panel: target language and style, input box, streaming result and recent history">

## Install

Open the link, then open the downloaded file — Metrix.Bar imports `.bar` files directly.

- [`hy-translate.bar`](https://cdn.jsdelivr.net/gh/0tt0/hy-translate-bar@v0.1.0/hy-translate.bar)

Or paste this into your browser's address bar to import straight from the CDN:

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fhy-translate-bar%40v0.1.0%2Fhy-translate.bar&sha256=17439dcce041dd6bb2b6b9239212bf4b005dcb3e051fc9f0a6a18e26bad56660
```

GitHub strips custom schemes from rendered Markdown, so that link is copyable text rather than a clickable anchor. You can also drag `hy-translate.bar` from this repository onto Metrix.Bar.

The dashboard language follows your Metrix.Bar display language — Chinese for `zh*` locales, English otherwise. The language is captured when the dashboard's Worker is created, so reload the dashboard after switching your system or host language.

## What you get

- **Selection actions** — pick "Translate" (or "Look up" for a single word) on the selection bar in any app. The result appears in a popover next to the selection, with pin, copy, retry and stop.
- **A panel for typing and pasting** — `Cmd/Ctrl+Enter` to translate, streaming output, plus the detected language, character count and elapsed time.
- **Word lookups** — pronunciation, part of speech, senses, context match and bilingual examples, filled in as the answer streams (the raw JSON envelope is never shown). Click the speaker to hear the word.
- **Screenshot OCR** — capture a region, drop an image on the panel or the menu bar icon, or paste an image; the text is recognized locally (macOS Vision) and translated.
- **38 languages plus Auto**, and 9 styles (default, academic, casual, popular science, business, news, promotional, novel, legal).
- **An optional global shortcut** — translates the selection and opens the popover, or opens the panel when nothing is selected.
- **Recent history** — the last 20 translations, one click to restore, with a confirmed clear.
- **Light and dark themes** from the host, and a flat panel surface without an outer shadow.

<img src="docs/screenshot-word.webp" width="520" alt="A word lookup: pronunciation, senses and a bilingual example">

<img src="docs/screenshot-popover.webp" width="520" alt="The selection popover next to the selected text">

## Using it

- In the panel: `Cmd/Ctrl+Enter` translates, `Cmd/Ctrl+R` retries, `Cmd/Ctrl+C` copies the result, `Esc` clears the input.
- Target language and style can be changed in the panel or in dashboard settings. The panel selection overrides the setting for the session, and restoring a history entry brings its language and style back.
- Drag an image onto the panel or the menu bar icon, paste an image into the input box, or use the crop button to capture a screen region.
- The optional global shortcut is set in dashboard settings; reading the selection from it additionally needs the "Selected text" privacy switch.

## Good to know

- The service is anonymous: the dashboard signs in on first use and keeps the session **in memory only**. Restarting the app or reloading the dashboard simply signs in again.
- Word pronunciation uses the public [Youdao](https://dict.youdao.com) dictionary audio endpoint: when you click the speaker, the word is sent there to fetch MP3 audio. Everything else goes only to the translation service.
- This is an **unofficial** client of the Tencent Hunyuan translation service. Text you translate is sent to that service; availability, rate limits and results are not guaranteed, and it is not affiliated with or endorsed by Tencent. Verify important translations.
- Screenshot OCR runs locally and is macOS only. Selection actions are unavailable on Linux Wayland (host limitation).
- One request carries up to 10,000 characters; longer text is split on blank lines and translated in order. Selection actions accept up to 8,000 characters, the panel accepts more.

## Development

See [AGENTS.md](AGENTS.md) for the architecture, the explicit state machines, the dependency policy (zero runtime dependencies, with measurements) and the host quirks this project works around.

```sh
pnpm install
pnpm build   # src/ → hy-translate.bar
pnpm test    # 76 unit tests (pure logic, orchestration, upstream client)
pnpm check   # XML, script syntax, apis audit, build freshness + tests
```

UI state self-check — renders 32 states against mocked responses, asserts copy and layout stability, and writes screenshots to [`docs/ui-states/`](docs/ui-states):

```sh
MB_TOKEN=<token from Metrix.Bar → Agent → Copy Prompt> python3 scripts/ui-states.py
```

## Credits & license

- The upstream contract (anonymous sign-in, headers, scenes, styles, SSE shape) was learned from [cdredfox/magpie-hy-translate](https://github.com/cdredfox/magpie-hy-translate) (MIT). This dashboard is an independent implementation; no code was copied.
- Icons come from [Remix Icon](https://remixicon.com) via Iconify (Apache-2.0); the menu bar glyph is `ri:translate`.
- Not affiliated with Tencent. "Tencent" and "Hunyuan" are trademarks of their owner, used only to identify the service.

[Apache-2.0](LICENSE).
