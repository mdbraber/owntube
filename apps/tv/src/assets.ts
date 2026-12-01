// Bundled brand images, copied from apps/web/public (regenerate from there if
// the logo changes). Metro resolves these requires to asset ids.
import { VARIANT } from "@/lib/variant";

/** OwnTube Kids and Music have their own (assets/<variant>/make-art.py). */
export const LOGO_WORDMARK =
  VARIANT === "kids"
    ? require("../assets/kids/logo-wordmark.png")
    : VARIANT === "music"
      ? require("../assets/music/logo-wordmark.png")
      : require("../assets/logo-wordmark.png");
export const LOGO = require("../assets/logo.png");
