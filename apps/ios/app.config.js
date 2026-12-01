/**
 * app.json, or with APP_VARIANT=kids the OwnTube Kids app (or =music, OwnTube
 * Music, below): its own name, icon
 * and bundle id (it installs beside OwnTube), and none of OwnTube's extras
 * (widget, quick actions, background audio). Its screens are the web app's
 * Kids pages (app/_layout.tsx, src/kids/kids-root.tsx).
 */
/**
 * A variant's Android settings: its own package and icon, and none of
 * OwnTube's YouTube links (those open OwnTube itself).
 */
function variantAndroid(config, pkg, art, background) {
  const { intentFilters: _, ...android } = config.android;
  return {
    ...android,
    package: pkg,
    icon: `./assets/${art}/icon.png`,
    adaptiveIcon: {
      foregroundImage: `./assets/${art}/android-foreground.png`,
      backgroundColor: background,
    },
  };
}

const KIDS = process.env.APP_VARIANT === "kids";
const MUSIC = process.env.APP_VARIANT === "music";

/**
 * APP_VARIANT=music: OwnTube Music, the web app's Music pages with songs
 * played natively (background audio, lock screen); no widget or quick
 * actions.
 */
function musicApp(config) {
  return {
    ...config,
    name: "OwnTube Music",
    slug: "owntube-music-ios",
    scheme: "owntube-music",
    icon: "./assets/music/icon.png",
    backgroundColor: "#030303",
    userInterfaceStyle: "dark",
    ios: { ...config.ios, bundleIdentifier: "org.owntube.music" },
    android: variantAndroid(config, "org.owntube.music", "music", "#030303"),
    plugins: config.plugins.filter(
      (p) => p !== "./plugins/with-widget" && p !== "expo-quick-actions",
    ),
    extra: { ...config.extra, variant: "music" },
  };
}

module.exports = ({ config }) => {
  if (MUSIC) return musicApp(config);
  if (!KIDS) return { ...config, extra: { ...config.extra, variant: "main" } };
  const { UIBackgroundModes: _, ...infoPlist } = config.ios.infoPlist;
  return {
    ...config,
    name: "OwnTube Kids",
    slug: "owntube-kids-ios",
    scheme: "owntube-kids",
    icon: "./assets/kids/icon.png",
    backgroundColor: "#FFC531",
    userInterfaceStyle: "light",
    ios: {
      ...config.ios,
      bundleIdentifier: "org.owntube.kids",
      infoPlist,
    },
    android: variantAndroid(config, "org.owntube.kids", "kids", "#FFC531"),
    plugins: config.plugins.filter(
      (p) =>
        p !== "./plugins/with-widget" &&
        p !== "expo-quick-actions" &&
        !(Array.isArray(p) && p[0] === "expo-video"),
    ),
    extra: { ...config.extra, variant: "kids" },
  };
};
