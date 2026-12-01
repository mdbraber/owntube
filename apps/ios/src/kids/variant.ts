import Constants from "expo-constants";

const variant = (
  Constants.expoConfig?.extra as { variant?: string } | undefined
)?.variant;

/** This build is OwnTube Kids (`APP_VARIANT=kids`, see app.config.js). */
export const IS_KIDS = variant === "kids";

/** This build is OwnTube Music (`APP_VARIANT=music`). */
export const IS_MUSIC = variant === "music";
