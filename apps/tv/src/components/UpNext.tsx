import type { UnifiedVideo } from "@web/server/catalog/types";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { FocusButton } from "@/components/FocusButton";
import { VideoRow } from "@/components/VideoRow";
import { createStyles } from "@/lib/ui-scale";
import { useThumbnail } from "@/lib/use-thumbnail";
import { colors, fontSize, radius, spacing } from "@/theme";

/** Seconds the card counts down before playing the next video by itself. */
export const UP_NEXT_COUNTDOWN_SECONDS = 10;

type Props = {
  video: UnifiedVideo;
  /** "Queue", a playlist name… — omitted for related videos. */
  contextLabel?: string;
  /** Counts down and then plays when on; otherwise waits for OK. */
  autoplay: boolean;
  /** Other videos to pick instead (the finished video's related ones). */
  more: UnifiedVideo[];
  onPlay: () => void;
  onCancel: () => void;
  /** Plays one of `more` instead. */
  onSelect: (videoId: string) => void;
};

/**
 * End-of-video screen, like the YouTube TV app's: what plays next, large, with
 * "Play now" focused so a single OK continues, and a row of other videos under
 * it. With autoplay on it plays by itself after a countdown; moving to the row
 * stops the countdown, so browsing it is never cut short.
 */
export function UpNext({
  video,
  contextLabel,
  autoplay,
  more,
  onPlay,
  onCancel,
  onSelect,
}: Props) {
  const [remaining, setRemaining] = useState(UP_NEXT_COUNTDOWN_SECONDS);
  const [browsing, setBrowsing] = useState(false);
  const counting = autoplay && !browsing;
  const thumbnail = useThumbnail(video);

  useEffect(() => {
    if (!counting) return;
    if (remaining <= 0) {
      onPlay();
      return;
    }
    const timer = setTimeout(() => setRemaining((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [counting, remaining, onPlay]);

  return (
    <View style={styles.scrim}>
      <View style={styles.next}>
        <Image
          source={thumbnail.uri ? { uri: thumbnail.uri } : undefined}
          style={styles.thumb}
          resizeMethod="resize"
          onError={thumbnail.onError}
        />
        <View style={styles.copy}>
          <Text style={styles.eyebrow}>
            {contextLabel ? `Up next in ${contextLabel}` : "Up next"}
            {counting ? ` · playing in ${remaining}` : ""}
          </Text>
          <Text style={styles.title} numberOfLines={3}>
            {video.title}
          </Text>
          {video.channelName ? (
            <Text style={styles.channel} numberOfLines={1}>
              {video.channelName}
            </Text>
          ) : null}
          {/* Both plain: a primary fill would stay red with focus on Cancel. */}
          <View style={styles.buttons}>
            <FocusButton
              label="Play now"
              onPress={onPlay}
              hasTVPreferredFocus
            />
            <FocusButton label="Cancel" onPress={onCancel} />
          </View>
        </View>
      </View>

      {more.length > 0 ? (
        <View style={styles.more}>
          <VideoRow
            title="More videos"
            videos={more}
            onSelect={onSelect}
            onCardFocusChange={(focused) => {
              if (focused) setBrowsing(true);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const THUMB_WIDTH = 400;

const styles = createStyles({
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    justifyContent: "space-between",
    paddingTop: spacing.screen * 1.5,
  },
  next: {
    flexDirection: "row",
    gap: spacing.lg,
    paddingHorizontal: spacing.screen,
    alignItems: "center",
  },
  thumb: {
    width: THUMB_WIDTH,
    height: (THUMB_WIDTH * 9) / 16,
    borderRadius: radius.card,
    backgroundColor: colors.muted,
  },
  copy: { flex: 1, gap: spacing.sm },
  eyebrow: {
    color: colors.mutedForeground,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  title: {
    color: colors.foreground,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  channel: { color: colors.mutedForeground, fontSize: fontSize.md },
  buttons: { flexDirection: "row", gap: spacing.md, marginTop: spacing.sm },
  more: { paddingLeft: spacing.screen, paddingBottom: spacing.md },
});
