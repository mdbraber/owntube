# OwnTube TV (`apps/tv`)

Android TV / Fire TV lean-back client for OwnTube. It is a **thin consumer** of the web app's
`AppRouter` over tRPC and has no backend of its own. Built with Expo SDK 58 +
`react-native-tvos` 0.88 (new architecture); playback is ExoPlayer through `expo-video`.

Roadmap: [`docs/TV-PARITY-PLAN.md`](../../docs/TV-PARITY-PLAN.md).

## What it does

- **Sign-in** by device pairing (code + QR, approved from the web app), with email + password as
  a fallback. Several accounts can be paired: "Who's watching" at start, and Settings → Switch or
  add profile. An expired session returns to sign-in.
- **Home** mirrors the web home: a hero, Continue watching, then the user's web home blocks as
  rows. **Sections** in a D-pad sidebar (order editable in Settings): Home, Search (text and
  voice, suggestions, recent searches, channel results, sort), Queue, Subscriptions (every
  channel, tags, new-upload dots), Recommended (with a Shorts row), Trending, Shorts (vertical
  player, Up/Down between shorts), Saved, Playlists, History, Settings. Channel pages have
  Videos / Shorts / Playlists / Similar tabs and tag chips.
- **Long-press OK** on any card opens its menu: queue, save, save to playlist, mark watched, not
  interested, don't recommend channel, go to channel, plus reorder/remove on Queue, Playlists and
  History.
- **Player**: server DASH (`/dash/<id>/manifest.mpd`, with `maxHeight` for the quality choice) and
  fallbacks, live via `/dash/<id>/live.mpd` (LIVE badge, Go live), a settings panel (quality,
  captions, audio language, speed, chapters, save to playlist, stats), SponsorBlock marks and
  skip/undo, subscribe, description and comments, and an Up next card that plays on through the
  queue, a playlist or the row a video came from (remote next/previous keys too). Upcoming,
  age-restricted and unavailable videos say so, with Retry.
- **Android TV**: videos left part-way appear in the launcher's Continue watching row
  (`modules/watch-next`); YouTube links offer OwnTube in "Open with"; now-playing metadata for the
  system and the Assistant; **Play on TV** from the web watch page reaches a TV that is on.

Settings shared with the web (playback quality, autoplay, SponsorBlock, home blocks…) are read
from and written to `settings.*` on the server; device-only preferences (sidebar order, caption
language, speed, recent searches, profiles) stay on the TV.

## Server

No server is built into the apps. On first launch every TV app (OwnTube, Kids,
Music) asks for the OwnTube server (the address you open in a browser), checks
that an OwnTube answers there, then goes to sign-in. Installs signed in before
this setting existed are asked once and keep their sign-in. To change it later:
OwnTube's Settings → Server; Kids' parents' menu (behind the PIN); Music's
"Change server" in its rail; or "Change" on any sign-in screen. On the Android
emulator, the host machine is `http://10.0.2.2:<port>`.

## Build

```bash
pnpm install --frozen-lockfile   # in apps/tv: its own pnpm root; corepack picks pnpm 12 from package.json
CI=1 pnpm run prebuild   # EXPO_TV=1 expo prebuild
cd android
NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --no-daemon
# → android/app/build/outputs/apk/release/app-release.apk (debug-signed for now)
```

- `apps/tv` is not part of the root workspace, so a root `pnpm install` does not install it. Its
  lockfile is written by pnpm 12, which `packageManager` pins; corepack or pnpm itself fetches
  that version (pnpm 9 and 10 stop with "packages field missing" or
  `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`). The lockfile's second document records the pinned
  pnpm's own packages: after changing the pin, run `pnpm install` once without
  `--frozen-lockfile` and commit the lockfile. It
  installs a flat, npm-style `node_modules` (`nodeLinker: hoisted` in `pnpm-workspace.yaml`),
  which React Native and Metro expect.
- `EXPO_TV=1` (set by the `prebuild`/`android` scripts) makes `@react-native-tvos/config-tv`
  generate a TV build.
- RN 0.88 needs NDK 27.1 (`ndk;27.1.12297006`), SDK 37 (`platforms;android-37`) and
  `build-tools;37.0.0`; Gradle installs any that are missing on the first build.
- For development against Metro instead: `pnpm run android`.
- `EXPO_PUBLIC_BUILD_ID=<git sha>` shows the build in Settings → About.

## OwnTube Kids

The same code builds a second app, **OwnTube Kids** (`org.owntube.kids.tv`), when
`APP_VARIANT=kids` is set at prebuild *and* build time (app.config.js; the variant is read
when the JS bundle is made):

```bash
APP_VARIANT=kids CI=1 pnpm run prebuild:kids
cd android
APP_VARIANT=kids NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --no-daemon
# tvOS: pnpm prebuild:tvos:kids, then build ios/OwnTubeKids.xcworkspace
```

It installs beside OwnTube, with its own name and artwork (`assets/kids`, made by
`assets/kids/make-art.py`) and none of OwnTube's YouTube-link handling, voice search or Top
Shelf. It pairs as a Kids device: the server marks its token Kids-only and answers nothing
but YouTube Kids (`kids.*`), at the age level and with the blocked channels set in the web's
Kids parent settings (`/kids/parent`), and plays only videos YouTube Kids listed. Its screens
are in `src/kids` (home with categories, channels, search, a simple player); the parents' lock
asks for the PIN set on the web, then offers sign-out and changing the server. A parent
blocks a channel from the player: Down, then "Parents: block this channel".

Prebuild writes `android/` and `ios/` for one variant at a time: run the other's prebuild
before building it.

## OwnTube Music

`APP_VARIANT=music` builds **OwnTube Music** (`org.owntube.music.tv`) the same way
(`pnpm prebuild:music`, `pnpm prebuild:tvos:music`; set the variable for the build too). It
signs in like OwnTube (profiles included) and shows `src/music/MusicTvApp.tsx`: the Music
screens, a Library, and one audio player for the whole app (`src/music/music-player.tsx`),
playing the gateway's audio-only stream. Artwork: `assets/music/make-art.py`.

## Releases

- **Version:** every release bumps `version` in `package.json`, and only there. It follows
  [semver](https://semver.org): patch (0.2.0 → 0.2.1) for bug fixes, minor (0.2.1 → 0.3.0) for
  new features, major for breaking changes (e.g. a TV build that needs a newer server).
  `android.versionCode`, which the update check and Android's installer compare, is derived:
  major × 10000 + minor × 100 + patch (0.4.0 → 400), so minor and patch stay below 100.
  `app.config.js` sets both for Expo, and the `with-version-from-package` plugin makes gradle
  read them from `package.json` at build time, so a bump needs no new `expo prebuild`.
- **Signing:** set `OWNTUBE_TV_KEYSTORE` (plus `OWNTUBE_TV_KEYSTORE_PASSWORD`,
  optionally `OWNTUBE_TV_KEY_ALIAS` / `OWNTUBE_TV_KEY_PASSWORD`) for both
  prebuild and gradle. `plugins/with-release-signing.js` then signs the release
  build with that key instead of the debug key. Keep the keystore outside the
  repo. Create one once:
  `keytool -genkeypair -v -keystore owntube-tv.jks -alias owntube-tv -keyalg RSA -keysize 2048 -validity 10000`.
  A TV with a debug-signed build has to uninstall it before the first
  release-signed install, because Android refuses a signature change.
- **Publishing an update:** put the APK and an `update.json` in the web app's
  TV releases directory (`$OWNTUBE_TV_RELEASES_DIR`, default
  `apps/web/data/tv-releases/`):

  ```json
  { "version": "0.4.0", "versionCode": 400,
    "apkUrl": "/tv/download/owntube-tv-0.4.0.apk", "notes": "What changed" }
  ```

  The server serves it at `/tv/update.json` and the APK at
  `/tv/download/<file>.apk`. Settings → About on the TV shows "Update
  available" with the download URL, e.g. for the Downloader app.
- **One channel per app:** OwnTube, Kids and Music each check their own file,
  so one never offers another's APK: `update.json` (OwnTube),
  `update-kids.json` and `update-music.json` (`/tv/update.json?channel=kids`,
  `?channel=music`), in the same directory, with distinctly named APKs
  (`owntube-kids-tv-<version>.apk`, `owntube-music-tv-<version>.apk`). Kids
  shows an available update in its parents' menu, Music in its side rail.
  (Kids and Music builds before 0.14.0 never checked for updates.)

The Android toolchain does not need to be installed on the host: the
`reactnativecommunity/react-native-android` Docker image works, with the repo copied (not
bind-mounted, if it is not writable by the container user) and the SDK, Gradle cache and pnpm
store on volumes.

### Building on Windows

The release build works on Windows (Git Bash) with a short checkout path, because CMake and
ninja hit the 260-character path limit:

- **Use a short checkout path**, e.g. a worktree at `C:\ot`
  (`git worktree add C:\ot main`). The native builds put the absolute source path into their
  object directories (`.cxx/.../CMakeFiles/react_codegen_rnsvg.dir/C_/Users/...`), so a repo
  under `C:\Users\<name>\...` fails in `:app:buildCMakeRelWithDebInfo` or in
  `expo-modules-core:configureCMakeRelWithDebInfo` (`prefab_command.bat`). `subst` does not
  help: Node resolves the drive back to its real path and Gradle fails with "different roots".
- The flat `node_modules` (see [Build](#build)) already keeps the paths inside it short; pnpm's
  default `node_modules/.pnpm/<pkg>@<version>_<hash>/` layout would add ~60 characters to every
  native path.

With `core.autocrlf=true`, check out `patches/*.patch` with LF (the repo's `.gitattributes`
does this); a CRLF patch no longer matches its hash in the lockfile.

```bash
cd /c/ot/apps/tv
pnpm install --frozen-lockfile
CI=1 EXPO_TV=1 npx expo prebuild --platform android --clean
cd android
NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --no-daemon
```

## Test on the emulator

```bash
yes | sdkmanager "emulator" "system-images;android-34;android-tv;x86"
echo no | avdmanager create avd -n tv -k "system-images;android-34;android-tv;x86" -d tv_1080p
emulator -avd tv -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect &
adb wait-for-device && adb shell getprop sys.boot_completed      # wait for "1"

adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell monkey -p org.owntube.tv -c android.intent.category.LEANBACK_LAUNCHER 1
adb shell input keyevent DPAD_DOWN        # UP / LEFT / RIGHT / CENTER / BACK
adb exec-out screencap -p > shot.png
adb logcat -d -s ReactNativeJS:V ExoPlayerImpl:V AndroidRuntime:E
```

- The API 34 TV image is **x86 only** (no x86_64): build with `-PreactNativeArchitectures=x86`
  for the emulator.
- The emulator needs `/dev/kvm` access (in a container: `--device /dev/kvm` and a user that can
  open it).
- Sign in by reading the pairing code off a screenshot and approving it at `/tv/pair` on the web
  app (codes expire after 10 minutes; relaunch for a fresh one).

## Monorepo / Metro notes

- `metro.config.js` watches the workspace root and resolves from both `apps/tv/node_modules` and
  the root `node_modules`. If a module fails to resolve, start here.
- `unstable_enablePackageExports` is on because some deps (e.g. `copy-anything` via superjson)
  are exports-only.
