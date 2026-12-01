import * as ScreenOrientation from "expo-screen-orientation";
import { Dimensions, Platform } from "react-native";

/**
 * Phones, as YouTube's app: browsing stays portrait, and only the player
 * panel turns with the phone (into a full-screen video). Tablets (iPad, a
 * large Android screen) turn freely.
 */
export const isPhone =
  Platform.OS === "ios"
    ? !Platform.isPad
    : // Android: a phone is under 600dp on its short side (Material's breakpoint).
      Math.min(
        Dimensions.get("screen").width,
        Dimensions.get("screen").height,
      ) < 600;

/** Portrait for browsing (iPhone). */
export function lockToPortrait() {
  if (!isPhone) return;
  void ScreenOrientation.lockAsync(
    ScreenOrientation.OrientationLock.PORTRAIT_UP,
  ).catch(() => {});
}

/** Let the player panel turn with the phone. */
export function allowRotation() {
  if (!isPhone) return;
  void ScreenOrientation.unlockAsync().catch(() => {});
}

/** How long after leaving full screen the phone's own rotation takes over. */
const RELEASE_AFTER_MS = 1500;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * The player's full-screen button: the panel turns sideways and stays there
 * until the button is pressed again (as YouTube's), whichever way the phone
 * is held.
 */
export function enterLandscape() {
  if (!isPhone) return;
  if (releaseTimer) clearTimeout(releaseTimer);
  void ScreenOrientation.lockAsync(
    ScreenOrientation.OrientationLock.LANDSCAPE,
  ).catch(() => {});
}

/**
 * Leaving full screen: back to portrait, then the phone's rotation decides
 * again, so turning it sideways still goes full screen.
 */
export function exitLandscape() {
  if (!isPhone) return;
  if (releaseTimer) clearTimeout(releaseTimer);
  void ScreenOrientation.lockAsync(
    ScreenOrientation.OrientationLock.PORTRAIT_UP,
  )
    .catch(() => {})
    .then(() => {
      releaseTimer = setTimeout(allowRotation, RELEASE_AFTER_MS);
    });
}
