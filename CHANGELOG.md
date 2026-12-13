# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- No server is built into the apps any more: every TV and phone app (OwnTube, Kids, Music; Android TV, Apple TV, iPhone, Android) asks for the OwnTube server on first launch, and every one can change it later (OwnTube: Settings; Kids: parent settings or the parents' menu, behind the PIN; Music TV: "Change server" in the rail; Music phone: the Library page). `EXPO_PUBLIC_OWNTUBE_URL` is gone. TVs signed in from before are asked once and keep their sign-in.

- Kids (web): YouTube Kids with its own interface at `/kids`: big category buttons (Shows, Music, Learning, Explore; Gaming for older children) in each category's colour, large video tiles, channel pages, search, and a stripped-down player whose next video is YouTube Kids' own suggestion. Read through the gateway (`/api/kids/*`, cached) at the age level the parent picks (Preschool, Younger, Older). Parent settings (`/kids/parent`): a four-digit PIN, the age level, search on or off, and blocked channels. "Start Kids mode" locks the browser: the lock lives in the session token, every other page redirects to `/kids`, every API call outside Kids is refused, and only videos YouTube Kids itself listed play. The PIN (five tries, then a 5-minute wait) or signing in again with the account password unlocks it; clearing cookies signs the browser out rather than unlocking it. A parent can block a channel from under one of its videos with the PIN.

- OwnTube Kids apps: separate apps from the same code, installed beside OwnTube.
  - Web: `/kids` installs as its own app ("OwnTube Kids", `kids.webmanifest`, own icon), opening at `/kids`.
  - Android TV and Apple TV (`org.owntube.kids.tv`, `APP_VARIANT=kids`): Kids screens only (home with categories, channels, search, a simple player with YouTube Kids' suggestions at the end). It pairs as a Kids device: its token is Kids-only on the server, so it reaches nothing but YouTube Kids, with the web's Kids settings. The parents' lock (PIN) signs out or changes the server; Down in the player blocks a channel.
  - iPhone and iPad (`org.owntube.kids`, `APP_VARIANT=kids`): the web Kids pages full screen and nothing else; a parent signs in once in the app and starts Kids mode.

- OwnTube Music: YouTube Music as an app of its own, audio first.
  - Web (`/music`, installable as "OwnTube Music"): its own dark frame (Home, Explore, Library; search on top; bottom tabs and a mini player on phones), a player that stays while pages change, and Now playing with the cover, Up next, Lyrics and Related. Songs play as audio alone (the gateway's `audio.m4a`); a Song/Video switch shows the video from the same point. Shuffle, repeat (all, one), play next, add to queue, start radio, and the system's media controls (Media Session).
  - Library (signed in): liked songs (the heart), saved albums, playlists and artists, your OwnTube playlists (new ones, and "Add to playlist" on any song), and History / Listen again. Stored on the server (`music_saved`, `music_plays`), so web, TV and iPhone share it.
  - Android TV and Apple TV (`org.owntube.music.tv`, `APP_VARIANT=music`): the Music screens with a Library, an audio player for the whole app, a now-playing strip, and Now playing (cover, controls, like, Up next, Lyrics, Video).
  - iPhone and iPad (`org.owntube.music`, `APP_VARIANT=music`): the web Music pages, with songs played natively so they go on with the screen locked and show on the lock screen; the app moves on to the next song by itself in the background.

- Android apps (phones and tablets): OwnTube (`org.owntube.app`), OwnTube Kids (`org.owntube.kids`) and OwnTube Music (`org.owntube.music`), from the same Expo project as the iPhone apps. Native tabs and player (background play with a media notification, picture in picture), Material icons, Android versions of Library, Settings and the player's settings sheet, Back that minimizes the player, and YouTube links opening in OwnTube.

- Music (web, TV): YouTube Music as a section of its own, at `/music` on the web and after Live in the TV sidebar. Its home shelves, new releases and trending, moods and genres, search, and album, playlist and artist pages, read through the gateway (`/api/music/*`, cached) as a signed-out visitor sees YouTube Music. Tracks play in the ordinary player: Play, Shuffle or a track starts the list with the rest queued (web) or as the up-next list (TV), so autoplay walks an album, a playlist or a track's radio. Long playlists are read up to 500 tracks, and the queue now holds 500.

- Watch page: a Lyrics tab on music videos (YouTube's Music category) when YouTube Music has lyrics for them. Other videos make no extra request.

- Player: a "Play on a TV" button (AirPlay, and Cast where the browser offers it) through the standard Remote Playback API. It only appears when a receiver is reachable. Every VOD stream can be cast, whatever plays it locally (hls.js, split audio, the peak limiter): the TV gets its own SABR HLS URL (`/hls/<id>/master.m3u8?for=cast`) through a hidden cast element, and the player's controls drive it while connected. Live streams cast their own element.

- Live streams (web, TV, iOS): "Still watching?" after 3 hours without interaction. The player unloads the stream, so it stops polling the live manifest (each poll is a request to YouTube), and a button loads it again at the live edge. VOD is unchanged.

- Playlists: a Memos button on a playlist's page shows each video's latest memo in its row, under the title: who and where (linked to the Slack message), when, and up to three lines of text, with earlier memos and long ones a click away. A line that only links to the video itself, and a closing "View in Slack" link, are left out there. It is an account setting, also in Settings, and off by default since memos are private. The memos come in one request for the whole playlist (`memos.byVideos`).

### Fixed

- Android TV (0.8.1): after pausing with OK the remote no longer goes dead in the player; the controls layer stays a real view, so the scrubber keeps focus (from PR 13).

- Web player: "Tap to unmute" stays until the video is unmuted and sits below the top bar; a failed source is reported once; Minimize, the mobile back button and leaving Shorts stay inside OwnTube; offline, a page that was never cached gets an offline page with Retry; after fullscreen a small window no longer pulls fullscreen-size video.

- Playback recovers at once when YouTube briefly refuses OwnTube ("try again later", a bot check): the gateway drops that YouTube session and asks again on a fresh one in the same request, instead of failing the next viewers until three refusals had replaced it.

- Watch page: when a video can't load, a plain explanation ("This video won't play right now") instead of Next.js's "Server Components render" error text, and it retries by itself after 3, 5, 10 and 20 seconds; "Try again now" retries at once.

- Gateway log: a YouTube page element youtubei.js cannot parse (shopping and ticket shelves, for example) is logged as one line the first time, instead of hundreds of lines of raw page data every time, which buried real errors.

- Memos: sending a Slack or link memo again fills in what the stored one lacks, such as who posted the message, without changing anything it already has. Memos imported before the sender knew the author get their name this way.

- AirPlay: the stall watchdog no longer seeks every ~12 s while the video plays on an Apple TV, which made the receiver rebuffer.

- iPhone/iPad: videos with captions failed to start on native HLS (`MEDIA_ERR_SRC_NOT_SUPPORTED`) and fell back to the progressive split path, which stalls on iOS and has no audio-language picker. Caption `<track>`s are now attached once the source has loaded metadata.

## [0.1.0] - 2026-04-27

First public release. The full backlog (P0 → P3) is implemented and reasonably stable on a single-user setup.

### Added

- **P0 — MVP**
  - Search, watch and history with Vidstack player and split-audio fallback
  - Like / dislike / save interactions
  - Piped primary + Invidious fallback proxy with 6h `video_cache` and stale-cache fallback when both upstreams are down
  - Auth.js v5 with credentials provider (bcrypt)
  - Process-wide upstream rate limiter (~60 req/min)
  - Vitest unit tests + Playwright smoke test
- **P1 — Core experience**
  - Personal recommendation feed (TF-IDF on titles + tags, cosine similarity, MMR with λ=0.7, time decay, 15% exploration)
  - Cold-start strategy for new accounts (categorized trending → related videos → full algorithm)
  - Trending page with regional selection
  - Subscriptions: subscribe to channels + chronological merged feed
  - Channel pages with profile and uploads
- **P2 — Polish**
  - Light/dark theme switcher (Zustand store + Tailwind v4)
  - `/settings` with per-user Piped/Invidious overrides, instance health checks, and JSON export/import
  - Picture-in-Picture button + keyboard shortcuts in the player (`i` for PiP, others wired to Vidstack defaults)
  - Docker Compose with healthcheck and `restart: unless-stopped`
  - Self-hosting guide ([docs/SELF-HOSTING.md](docs/SELF-HOSTING.md)) covering Invidious setup script, Piped guide pointer, public instance picker, and a backup cron template
- **P3 — Advanced**
  - Multi-user accounts with per-user data isolation
  - YouTube Takeout watch-history import (`takeout.importHistory`)
  - `/dashboard` with personal stats
  - `/playlists` for local playlists (schema + tRPC router)
  - PWA basics: manifest + service worker + registration

### Tooling / infra

- Biome 2 as the only linter/formatter (no ESLint, no Prettier)
- Drizzle ORM with `better-sqlite3`, migrations in `src/server/db/migrations/`
- pnpm 9.15 pinned via `packageManager`
- Multi-stage Dockerfile + Compose
- Optional self-hosted Invidious via `scripts/setup-invidious.sh`

[Unreleased]: https://github.com/mdbraber/owntube/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mdbraber/owntube/releases/tag/v0.1.0
