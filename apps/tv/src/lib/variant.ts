import Constants from "expo-constants";

/**
 * Which app this build is (`APP_VARIANT`, see app.config.js): OwnTube, OwnTube
 * Kids (a Kids-only device token and the Kids screens) or OwnTube Music (the
 * Music screens and an audio player of its own).
 */
export const VARIANT: "main" | "kids" | "music" = ((v) =>
  v === "kids" || v === "music" ? v : "main")(
  (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant,
);

export const IS_KIDS = VARIANT === "kids";
export const IS_MUSIC = VARIANT === "music";
