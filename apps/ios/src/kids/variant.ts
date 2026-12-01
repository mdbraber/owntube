import Constants from "expo-constants";

/** This build is OwnTube Kids (`APP_VARIANT=kids`, see app.config.js). */
export const IS_KIDS =
  (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant ===
  "kids";
