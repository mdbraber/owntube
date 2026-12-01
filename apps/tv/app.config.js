/**
 * app.json plus the version, which comes from package.json (the one place a
 * release bumps it); versionCode is derived (plugins/version-code.js).
 *
 * APP_VARIANT=kids builds OwnTube Kids instead, APP_VARIANT=music OwnTube
 * Music: each its own name, artwork and package (they install beside
 * OwnTube) and its own screens (src/lib/variant.ts). Kids signs in Kids-only
 * and leaves out OwnTube's ties into the system (YouTube links, voice search,
 * Top Shelf, microphone); Music leaves out YouTube links and Top Shelf.
 */
const { version } = require("./package.json");
const { versionCodeFor } = require("./plugins/version-code");

const VARIANT = process.env.APP_VARIANT;
const KIDS = VARIANT === "kids";
const MUSIC = VARIANT === "music";

/** OwnTube's plugin list for a variant: its artwork, minus what it leaves out. */
function variantPlugins(plugins, art, dropped) {
  return plugins
    .filter((p) => !dropped.has(Array.isArray(p) ? p[0] : p))
    .map((p) => {
      if (!Array.isArray(p) || p[0] !== "@react-native-tvos/config-tv")
        return p;
      const images = Object.fromEntries(
        Object.entries(p[1].appleTVImages).map(([key, value]) => [
          key,
          typeof value === "string"
            ? value.replace("./assets/appletv", `${art}/appletv`)
            : Object.fromEntries(
                Object.entries(value).map(([k, v]) => [
                  k,
                  v.replace("./assets/appletv", `${art}/appletv`),
                ]),
              ),
        ]),
      );
      return [
        p[0],
        {
          ...p[1],
          androidTVBanner: `${art}/banner.png`,
          appleTVImages: images,
        },
      ];
    });
}

/** A separate app: its own name, package, artwork and scheme. */
function variantApp(base, { name, slug, scheme, id, art, dropped }) {
  const { intentFilters: _, ...android } = base.android;
  return {
    ...base,
    name,
    slug,
    scheme,
    icon: `${art}/icon.png`,
    android: { ...android, package: id, icon: `${art}/icon.png` },
    ios: { ...base.ios, bundleIdentifier: id },
    plugins: variantPlugins(base.plugins, art, new Set(dropped)),
  };
}

module.exports = ({ config }) => {
  const base = {
    ...config,
    version,
    android: { ...config.android, versionCode: versionCodeFor(version) },
    plugins: [...(config.plugins ?? []), "./plugins/with-version-from-package"],
    extra: {
      ...config.extra,
      variant: KIDS ? "kids" : MUSIC ? "music" : "main",
    },
  };
  if (KIDS)
    return variantApp(base, {
      name: "OwnTube Kids",
      slug: "owntube-kids-tv",
      scheme: "owntube-kids",
      id: "org.owntube.kids.tv",
      art: "./assets/kids",
      // No YouTube links, voice search, microphone or Top Shelf.
      dropped: [
        "expo-speech-recognition",
        "./plugins/with-tv-search",
        "./plugins/with-top-shelf",
      ],
    });
  if (MUSIC)
    return variantApp(base, {
      name: "OwnTube Music",
      slug: "owntube-music-tv",
      scheme: "owntube-music",
      id: "org.owntube.music.tv",
      art: "./assets/music",
      // Voice search goes to OwnTube's search; Top Shelf shows OwnTube's videos.
      dropped: ["./plugins/with-tv-search", "./plugins/with-top-shelf"],
    });
  return base;
};
