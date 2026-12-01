/**
 * app.json plus the version, which comes from package.json (the one place a
 * release bumps it); versionCode is derived (plugins/version-code.js).
 *
 * APP_VARIANT=kids builds OwnTube Kids instead: its own name, artwork and
 * package (it installs beside OwnTube), Kids-only sign-in and screens
 * (src/lib/variant.ts), and none of OwnTube's ties into the system (YouTube
 * links, voice search, Top Shelf, microphone).
 */
const { version } = require("./package.json");
const { versionCodeFor } = require("./plugins/version-code");

const KIDS = process.env.APP_VARIANT === "kids";
const KIDS_ART = "./assets/kids";

/** OwnTube's plugin list, minus what the Kids app leaves out. */
function kidsPlugins(plugins) {
  const dropped = new Set([
    "expo-speech-recognition",
    "./plugins/with-tv-search",
    "./plugins/with-top-shelf",
  ]);
  return plugins
    .filter((p) => !dropped.has(Array.isArray(p) ? p[0] : p))
    .map((p) => {
      if (!Array.isArray(p) || p[0] !== "@react-native-tvos/config-tv")
        return p;
      const images = Object.fromEntries(
        Object.entries(p[1].appleTVImages).map(([key, value]) => [
          key,
          typeof value === "string"
            ? value.replace("./assets/appletv", `${KIDS_ART}/appletv`)
            : Object.fromEntries(
                Object.entries(value).map(([k, v]) => [
                  k,
                  v.replace("./assets/appletv", `${KIDS_ART}/appletv`),
                ]),
              ),
        ]),
      );
      return [
        p[0],
        {
          ...p[1],
          androidTVBanner: `${KIDS_ART}/banner.png`,
          appleTVImages: images,
        },
      ];
    });
}

module.exports = ({ config }) => {
  const base = {
    ...config,
    version,
    android: { ...config.android, versionCode: versionCodeFor(version) },
    plugins: [...(config.plugins ?? []), "./plugins/with-version-from-package"],
    extra: { ...config.extra, variant: KIDS ? "kids" : "main" },
  };
  if (!KIDS) return base;
  const { intentFilters: _, ...android } = base.android;
  return {
    ...base,
    name: "OwnTube Kids",
    slug: "owntube-kids-tv",
    scheme: "owntube-kids",
    icon: `${KIDS_ART}/icon.png`,
    android: {
      ...android,
      package: "org.owntube.kids.tv",
      icon: `${KIDS_ART}/icon.png`,
    },
    ios: { ...base.ios, bundleIdentifier: "org.owntube.kids.tv" },
    plugins: kidsPlugins(base.plugins),
  };
};
