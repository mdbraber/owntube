// Bundled brand images, copied from apps/web/public (regenerate from there if
// the logo changes). Metro resolves these requires to asset ids.
import { IS_KIDS } from "@/lib/variant";

/** OwnTube Kids (`APP_VARIANT=kids`) has its own (assets/kids/make-art.py). */
export const LOGO_WORDMARK = IS_KIDS
  ? require("../assets/kids/logo-wordmark.png")
  : require("../assets/logo-wordmark.png");
export const LOGO = require("../assets/logo.png");
