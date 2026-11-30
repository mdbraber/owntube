import { memo, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { formatTime, viaInstance } from "@/lib/format";
import { artistLine, type MusicItem } from "@/lib/music";
import { createStyles } from "@/lib/ui-scale";
import { colors, fontSize, monoFont, radius, spacing } from "@/theme";

/**
 * One track in a list: number or cover, title, artists, duration. Focus is
 * the white fill with dark text the app uses for list rows. OK plays from
 * here; a long press starts the track's radio.
 */
export const MusicTrackRow = memo(function MusicTrackRow({
  track,
  index,
  numbered,
  showAlbum = true,
  onPress,
  onLongPress,
  onFocus,
  hasTVPreferredFocus,
}: {
  track: MusicItem;
  index: number;
  numbered?: boolean;
  /** The album column; off where every track is from the same album. */
  showAlbum?: boolean;
  onPress: (index: number) => void;
  onLongPress?: (index: number) => void;
  onFocus?: (index: number) => void;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const line = artistLine(track);
  const tint = focused ? colors.focusForeground : colors.mutedForeground;
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => {
        setFocused(true);
        onFocus?.(index);
      }}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(index)}
      onLongPress={onLongPress ? () => onLongPress(index) : undefined}
      style={[styles.row, focused && styles.rowFocused]}
    >
      {numbered ? (
        <Text style={[styles.number, { color: tint }]}>{index + 1}</Text>
      ) : track.thumbnailUrl ? (
        <Image
          source={{ uri: viaInstance(track.thumbnailUrl) }}
          style={styles.thumb}
          resizeMethod="resize"
        />
      ) : (
        <View style={styles.thumb} />
      )}
      <View style={styles.copy}>
        <Text
          style={[styles.title, focused && styles.titleFocused]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        {line ? (
          <Text style={[styles.artist, { color: tint }]} numberOfLines={1}>
            {line}
          </Text>
        ) : null}
      </View>
      {showAlbum && track.album ? (
        <Text style={[styles.album, { color: tint }]} numberOfLines={1}>
          {track.album.name}
        </Text>
      ) : null}
      <Text style={[styles.duration, { color: tint }]}>
        {track.durationSec ? formatTime(track.durationSec) : ""}
      </Text>
    </Pressable>
  );
});

const styles = createStyles({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.shell,
  },
  rowFocused: { backgroundColor: colors.focusFill },
  number: {
    width: 32,
    textAlign: "right",
    fontFamily: monoFont,
    fontSize: fontSize.sm,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 6,
    backgroundColor: colors.muted,
  },
  copy: { flex: 1, gap: 2 },
  title: { color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" },
  titleFocused: { color: colors.focusForeground },
  artist: { fontSize: fontSize.sm },
  album: { width: 260, fontSize: fontSize.sm },
  duration: {
    width: 64,
    textAlign: "right",
    fontFamily: monoFont,
    fontSize: fontSize.sm,
  },
});
