# OwnTube Browser Extension

Lightweight Manifest V3 browser extension for **Chromium** (Chrome, Dia, Brave, Edge, Arc, Vivaldi) and **Firefox** (including Zen and LibreWolf) that automatically redirects YouTube links to your self-hosted OwnTube instance.

Uses `declarativeNetRequest` dynamic rules so redirects happen before YouTube loads, with zero background polling and zero npm dependencies.

## Features

- Redirects `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, and `youtube-nocookie.com`
- Normalizes `/shorts/<id>`, `/embed/<id>`, `/live/<id>`, `/v/<id>`, `/e/<id>`, and `youtu.be/<id>` directly to `/watch?v=<id>` (preserving query parameters like `t=` and `list=`)
- Forwards all other YouTube paths (`/@handle`, `/results?search_query=…`, `/playlist?list=…`, `/feed/…`) to OwnTube so OwnTube's middleware canonicalizes them and strips tracking parameters
- Configurable OwnTube URL via the toolbar popup (synced via `storage.sync`)
- Quick toggle to pause/resume redirects and an optional toggle for `music.youtube.com`

## Build

Requires Node.js 20+ (no `pnpm install` needed):

```bash
node apps/extension/build.mjs
```

This generates two ready-to-load extension folders:

- `apps/extension/dist/chromium`
- `apps/extension/dist/firefox`

## Install

### Chromium (Chrome, Dia, Brave, Edge, Arc, Vivaldi)

1. Run `node apps/extension/build.mjs`.
2. Open `chrome://extensions` (or `dia://extensions`, `edge://extensions`, `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `apps/extension/dist/chromium`.
5. Click the **OwnTube Redirect** toolbar icon and enter your OwnTube URL (for example `https://owntube.example.com`).

### Firefox (Firefox, Zen, LibreWolf)

#### Temporary install (development / testing)

1. Run `node apps/extension/build.mjs`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `apps/extension/dist/firefox/manifest.json`.
4. Click the **OwnTube Redirect** toolbar icon and enter your OwnTube URL.

#### Persistent install

Firefox requires extensions to be signed for permanent installation in standard release builds (or `xpinstall.signatures.required = false` in Firefox Developer Edition / Nightly / LibreWolf):

```bash
cd apps/extension/dist/firefox && zip -r ../owntube-redirect-firefox.xpi .
```

You can self-distribute and sign the `.xpi` via [addons.mozilla.org](https://addons.mozilla.org/developers/) (unlisted) or install it directly in Developer Edition / Nightly / Zen (when unsigned add-ons are enabled).

## Tests

```bash
node --test apps/extension/test/redirect-rules.test.mjs
```

## Layout

```
apps/extension/
  src/
    redirect-rules.js   Pure URL validation & declarativeNetRequest rule builder
    background.js       Syncs dynamic rules on startup and storage changes
    popup.html/.css/.js Minimal popup for configuring the instance URL & toggles
  manifests/
    chromium.json       MV3 manifest using service_worker
    firefox.json        MV3 manifest using background.scripts + gecko settings
  icons/                48px and 128px OwnTube icons
  test/                 Node built-in unit tests
  build.mjs             Zero-dependency build script for dist/chromium & dist/firefox
```
