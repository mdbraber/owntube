import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SymbolView } from "expo-symbols";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { Platform } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

type MaterialName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * The app's SF Symbols and the Material icon that stands for each on Android.
 * A symbol missing here shows as a dot on Android: add it when adding one.
 */
const ANDROID: Partial<Record<SFSymbol, MaterialName>> = {
  house: "home-outline",
  "house.fill": "home",
  "play.square.stack": "play-box-multiple-outline",
  "play.square.stack.fill": "play-box-multiple",
  "books.vertical": "bookshelf",
  "books.vertical.fill": "bookshelf",
  magnifyingglass: "magnify",
  bookmark: "bookmark-outline",
  "bookmark.fill": "bookmark",
  "clock.arrow.circlepath": "history",
  "dot.radiowaves.left.and.right": "access-point",
  gearshape: "cog-outline",
  "gearshape.fill": "cog",
  "music.note.list": "playlist-music",
  "play.rectangle.on.rectangle": "play-box-multiple-outline",
  "slider.horizontal.3": "tune-variant",
  sparkles: "creation",
  star: "star-outline",
  "text.line.first.and.arrowtriangle.forward": "playlist-play",
  xmark: "close",
  ellipsis: "dots-vertical",
  "arrow.down.right.and.arrow.up.left": "fullscreen-exit",
  "arrow.up.left.and.arrow.down.right": "fullscreen",
  "backward.end.fill": "skip-previous",
  "forward.end.fill": "skip-next",
  "forward.end": "skip-next-outline",
  "chevron.down": "chevron-down",
  "chevron.up": "chevron-up",
  "gobackward.10": "rewind-10",
  "goforward.10": "fast-forward-10",
  "pip.enter": "picture-in-picture-bottom-right",
  "square.and.arrow.up": "share-variant",
  "text.bubble": "comment-text-outline",
  "captions.bubble": "closed-caption-outline",
  "captions.bubble.fill": "closed-caption",
  "gauge.with.dots.needle.67percent": "speedometer",
  "play.fill": "play",
  "pause.fill": "pause",
  "hand.thumbsup": "thumb-up-outline",
  "hand.thumbsup.fill": "thumb-up",
  "hand.thumbsdown": "thumb-down-outline",
  "hand.thumbsdown.fill": "thumb-down",
};

/** The Material icon for an SF Symbol (Android). */
export function materialFor(name: SFSymbol): MaterialName {
  return ANDROID[name] ?? "circle-small";
}

/**
 * An SF Symbol on iPhone and iPad (SymbolView), its Material counterpart on
 * Android, where SF Symbols don't exist.
 */
export function Sym({
  name,
  tintColor,
  size = 24,
  style,
}: {
  name: SFSymbol;
  tintColor?: ColorValue;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (Platform.OS === "ios")
    return (
      <SymbolView name={name} tintColor={tintColor} size={size} style={style} />
    );
  return (
    <MaterialCommunityIcons
      name={materialFor(name)}
      size={size}
      color={tintColor as string | undefined}
      style={style as never}
    />
  );
}
