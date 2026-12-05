import { FILLED_ICON_PATHS } from "@web/lib/action-icon-paths";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

/**
 * The web player's icons (apps/web/src/components/player/player-icons.tsx),
 * drawn from the same paths, so the app's player looks like the web's.
 */
const PATHS = {
  play: FILLED_ICON_PATHS.play,
  pause: FILLED_ICON_PATHS.pause,
  previous: "M6 6h2v12H6zm3.5 6L18 18V6z",
  next: "M6 18l8.5-6L6 6v12zm10-12v12h2V6z",
  muted:
    "M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0021 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.17v2.06a8.99 8.99 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z",
  volume:
    "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  fullscreen:
    "M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z",
  exitFullscreen:
    "M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z",
  pip: "M19 7H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 10H5V9h14v8zm-8-7h7v5h-7z",
  /** Material's expand_more: the app's minimize (the web has no panel). */
  minimize: "M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z",
} as const;

export type GlyphName = keyof typeof PATHS | "more";

/** One of the web player's icons, white unless told otherwise. */
export function Glyph({
  name,
  size,
  color = "#fff",
}: {
  name: GlyphName;
  size: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      {name === "more" ? (
        // The web's ⋮ (More controls).
        <>
          <Circle cx="12" cy="5" r="2" />
          <Circle cx="12" cy="12" r="2" />
          <Circle cx="12" cy="19" r="2" />
        </>
      ) : (
        <Path d={PATHS[name]} />
      )}
    </Svg>
  );
}

/**
 * The web player's scrims: black fading out, from the top or the bottom edge
 * (its linear-gradient(to bottom|top, rgba(0,0,0,a), transparent)).
 */
export function Scrim({
  from,
  opacity,
  style,
}: {
  from: "top" | "bottom";
  opacity: number;
  style?: ViewStyle;
}) {
  const id = `scrim-${from}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient
            id={id}
            x1="0"
            y1={from === "top" ? "0" : "1"}
            x2="0"
            y2={from === "top" ? "1" : "0"}
          >
            <Stop offset="0" stopColor="#000" stopOpacity={opacity} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
