import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { UnifiedChannel, UnifiedVideo } from "@web/server/catalog/types";
import { memo, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { formatTime, viaInstance, videoThumbnailUrl } from "@/lib/format";
import { createStyles, s } from "@/lib/ui-scale";

/*
 * OwnTube Kids' look on the TV: a bright, warm background tinted with the open
 * category's colour, big rounded tiles in white frames, and a thick blue ring
 * plus a lift for focus, so a child always sees where they are.
 */

export const kidsColors = {
  cream: "#FFF6E0",
  ink: "#0F172A",
  sub: "#475569",
  white: "#FFFFFF",
  blue: "#2E5FD8",
  yellow: "#FFC531",
  red: "#E8453C",
  green: "#34A853",
  ring: "#2E5FD8",
} as const;

/** `hex` mixed into the cream background by `t` (0–1). */
export function tint(hex: string | undefined, t = 0.28): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return kidsColors.cream;
  const n = Number.parseInt(m[1] as string, 16);
  const base = [0xff, 0xf6, 0xe0];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mixed = c.map((v, i) =>
    Math.round((base[i] as number) * (1 - t) + v * t),
  );
  return `rgb(${mixed.join(",")})`;
}

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function categoryIcon(key: string): IconName {
  switch (key) {
    case "shows":
      return "television-classic";
    case "music":
      return "music";
    case "learning":
      return "lightbulb-on";
    case "explore":
      return "compass";
    case "gaming":
      return "gamepad-variant";
    default:
      return "star";
  }
}

export const KidsVideoTile = memo(function KidsVideoTile({
  video,
  width,
  onPress,
  hasTVPreferredFocus,
}: {
  video: UnifiedVideo;
  width: number;
  onPress: (video: UnifiedVideo) => void;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const height = Math.round((width * 9) / 16);
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(video)}
      style={[styles.tile, { width }, focused && styles.lifted]}
    >
      <View style={[styles.frame, focused && styles.frameFocused]}>
        <Image
          source={{ uri: videoThumbnailUrl(video) }}
          style={{ width: width - s(12), height: height - s(12) }}
          resizeMode="cover"
          resizeMethod="resize"
        />
        {video.durationSeconds ? (
          <Text style={styles.duration}>
            {formatTime(video.durationSeconds)}
          </Text>
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {video.title}
      </Text>
    </Pressable>
  );
});

export const KidsChannelBubble = memo(function KidsChannelBubble({
  channel,
  onPress,
}: {
  channel: UnifiedChannel;
  onPress: (channel: UnifiedChannel) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(channel)}
      style={[styles.bubble, focused && styles.lifted]}
    >
      <View style={[styles.avatarFrame, focused && styles.frameFocused]}>
        {channel.avatarUrl ? (
          <Image
            source={{ uri: viaInstance(channel.avatarUrl) }}
            style={styles.avatar}
            resizeMethod="resize"
          />
        ) : null}
      </View>
      <Text style={styles.bubbleName} numberOfLines={2}>
        {channel.name}
      </Text>
    </Pressable>
  );
});

/** A round button with an icon (search, parents, back). */
export function KidsRoundButton({
  icon,
  label,
  onPress,
  color = kidsColors.white,
  iconColor = kidsColors.ink,
  hasTVPreferredFocus,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  iconColor?: string;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityLabel={label}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={[
        styles.round,
        { backgroundColor: color },
        focused && styles.roundFocused,
      ]}
    >
      <MaterialCommunityIcons name={icon} size={s(34)} color={iconColor} />
    </Pressable>
  );
}

/** A pill-shaped button with text. */
export function KidsPill({
  label,
  onPress,
  primary,
  hasTVPreferredFocus,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={[
        styles.pill,
        primary && styles.pillPrimary,
        focused && styles.pillFocused,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          primary && styles.pillTextPrimary,
          focused && styles.pillTextFocused,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function KidsLogo() {
  return (
    <View style={styles.logo}>
      <Text style={styles.logoOwn}>owntube </Text>
      <Text style={[styles.logoKids, { color: kidsColors.red }]}>k</Text>
      <Text style={[styles.logoKids, { color: kidsColors.yellow }]}>i</Text>
      <Text style={[styles.logoKids, { color: kidsColors.green }]}>d</Text>
      <Text style={[styles.logoKids, { color: kidsColors.blue }]}>s</Text>
    </View>
  );
}

export function KidsMessage({
  title,
  detail,
}: {
  title: string;
  detail?: string;
}) {
  return (
    <View style={styles.message}>
      <Text style={styles.messageTitle}>{title}</Text>
      {detail ? <Text style={styles.messageDetail}>{detail}</Text> : null}
    </View>
  );
}

const styles = createStyles({
  tile: { gap: 8 },
  lifted: { transform: [{ scale: 1.06 }] },
  frame: {
    borderRadius: 26,
    borderWidth: 6,
    borderColor: kidsColors.white,
    backgroundColor: kidsColors.white,
    overflow: "hidden",
  },
  frameFocused: { borderColor: kidsColors.ring },
  duration: {
    position: "absolute",
    right: 10,
    bottom: 10,
    backgroundColor: "rgba(0,0,0,0.72)",
    color: kidsColors.white,
    fontWeight: "800",
    fontSize: 16,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  title: {
    color: kidsColors.ink,
    fontSize: 22,
    fontWeight: "800",
    paddingHorizontal: 4,
    lineHeight: 28,
  },
  bubble: { width: 150, alignItems: "center", gap: 8 },
  avatarFrame: {
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 6,
    borderColor: kidsColors.white,
    backgroundColor: kidsColors.white,
    overflow: "hidden",
  },
  avatar: { width: "100%", height: "100%" },
  bubbleName: {
    color: kidsColors.ink,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  round: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 5,
    borderColor: "transparent",
  },
  roundFocused: {
    borderColor: kidsColors.ring,
    transform: [{ scale: 1.1 }],
  },
  pill: {
    paddingHorizontal: 34,
    paddingVertical: 16,
    borderRadius: 999,
    backgroundColor: kidsColors.white,
    borderWidth: 5,
    borderColor: "transparent",
    alignItems: "center",
  },
  pillPrimary: { backgroundColor: kidsColors.blue },
  pillFocused: { borderColor: kidsColors.ink, transform: [{ scale: 1.05 }] },
  pillText: { color: kidsColors.ink, fontSize: 22, fontWeight: "900" },
  pillTextPrimary: { color: kidsColors.white },
  pillTextFocused: {},
  logo: {
    flexDirection: "row",
    alignItems: "baseline",
    backgroundColor: kidsColors.white,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  logoOwn: { color: kidsColors.ink, fontSize: 24, fontWeight: "900" },
  logoKids: { fontSize: 32, fontWeight: "900" },
  message: {
    alignSelf: "center",
    marginTop: 60,
    backgroundColor: kidsColors.white,
    borderRadius: 36,
    paddingHorizontal: 56,
    paddingVertical: 36,
    alignItems: "center",
    gap: 10,
    maxWidth: 760,
  },
  messageTitle: { color: kidsColors.ink, fontSize: 34, fontWeight: "900" },
  messageDetail: {
    color: kidsColors.sub,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },
});
