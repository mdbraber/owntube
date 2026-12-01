/**
 * app.json, or with APP_VARIANT=kids the OwnTube Kids app: its own name, icon
 * and bundle id (it installs beside OwnTube), and none of OwnTube's extras
 * (widget, quick actions, background audio). Its screens are the web app's
 * Kids pages (app/_layout.tsx, src/kids/kids-root.tsx).
 */
const KIDS = process.env.APP_VARIANT === "kids";

module.exports = ({ config }) => {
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
    plugins: config.plugins.filter(
      (p) =>
        p !== "./plugins/with-widget" &&
        p !== "expo-quick-actions" &&
        !(Array.isArray(p) && p[0] === "expo-video"),
    ),
    extra: { ...config.extra, variant: "kids" },
  };
};
