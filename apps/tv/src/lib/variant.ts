import Constants from "expo-constants";

/**
 * This build is OwnTube Kids (`APP_VARIANT=kids`, see app.config.js): it signs
 * in with a Kids-only device token and shows only the Kids screens.
 */
export const IS_KIDS =
  (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant ===
  "kids";
