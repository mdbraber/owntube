import { Host, Image, Menu, Picker, Text } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { chapterIndexAt } from "@web/lib/video-chapters";
import { useEvent } from "expo";
import { SymbolView } from "expo-symbols";
import {
  VideoAirPlayButton,
  type VideoPlayer,
  type VideoView,
} from "expo-video";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  Text as RNText,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { actOnNotice, SEGMENT_COLORS, useSponsor } from "@/player/sponsor";
import type { NowPlaying } from "@/player/store";

/** The controls hide this long after the last touch while playing. */
const HIDE_AFTER_MS = 3000;
/** Two taps within this are a double tap (seek), not two toggles. */
const DOUBLE_TAP_MS = 300;
/** Seconds a double tap, or the skip buttons, move. */
const SKIP_SECONDS = 10;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const BRAND = "#f23662";

/**
 * Our own player controls over the native video, YouTube-style, instead of
 * Apple's: they carry what AVKit's can't (SponsorBlock marks and skips,
 * chapters, a minimize button, double-tap seeking), and keep what only Apple
 * provides through its own pieces: the AirPlay button, Picture-in-Picture
 * (also automatic on leaving the app), and Now Playing on the lock screen.
 *
 * - Tap shows or hides them; they hide after a few seconds while playing.
 * - Double tap on the left or right half: 10 seconds back or forward.
 * - Drag along the progress bar to scrub; the chapter shows while you do.
 * - Full screen turns the phone sideways (see the player panel).
 */
export function PlayerChrome({
  player,
  viewRef,
  nowPlaying,
  fullscreen,
  onMinimize,
  onToggleFullscreen,
}: {
  player: VideoPlayer;
  viewRef: RefObject<VideoView | null>;
  nowPlaying: NowPlaying;
  /** The video fills the screen (phone sideways). */
  fullscreen: boolean;
  onMinimize: () => void;
  /** Null where there's no full screen to toggle (iPad). */
  onToggleFullscreen: (() => void) | null;
}) {
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: player.bufferedPosition,
  });
  const sponsor = useSponsor();
  const insets = useSafeAreaInsets();
  // Sideways, keep the controls clear of the notch and the rounded corners.
  const sides = fullscreen
    ? {
        paddingLeft: Math.max(insets.left, 24),
        paddingRight: Math.max(insets.right, 24),
      }
    : null;
  const live = Boolean(nowPlaying.video.isLive);
  const duration = player.duration || nowPlaying.video.durationSeconds || 0;

  const [visible, setVisible] = useState(true);
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const [seekBubble, setSeekBubble] = useState<"back" | "forward" | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);
  const width = useRef(0);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (player.playing) setVisible(false);
    }, HIDE_AFTER_MS);
  }, [player]);

  const reveal = useCallback(() => {
    setVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  // Paused, they stay; playing again, they go after a while.
  useEffect(() => {
    if (isPlaying) scheduleHide();
    else setVisible(true);
  }, [isPlaying, scheduleHide]);

  useEffect(
    () => () => {
      for (const t of [hideTimer, tapTimer, bubbleTimer]) {
        if (t.current) clearTimeout(t.current);
      }
    },
    [],
  );

  const seekBy = useCallback(
    (seconds: number) => {
      const target = Math.max(0, player.currentTime + seconds);
      player.currentTime = duration > 0 ? Math.min(target, duration) : target;
    },
    [player, duration],
  );

  const onSurfacePress = useCallback(
    (event: GestureResponderEvent) => {
      const now = Date.now();
      const x = event.nativeEvent.locationX;
      if (!live && now - lastTap.current < DOUBLE_TAP_MS) {
        // Double tap: seek on that side, and don't toggle the controls.
        if (tapTimer.current) clearTimeout(tapTimer.current);
        lastTap.current = 0;
        const forward = x > width.current / 2;
        seekBy(forward ? SKIP_SECONDS : -SKIP_SECONDS);
        setSeekBubble(forward ? "forward" : "back");
        if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
        bubbleTimer.current = setTimeout(() => setSeekBubble(null), 600);
        return;
      }
      lastTap.current = now;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = setTimeout(
        () => {
          if (visible) setVisible(false);
          else reveal();
        },
        live ? 0 : DOUBLE_TAP_MS,
      );
    },
    [live, seekBy, visible, reveal],
  );

  const togglePlay = useCallback(() => {
    if (player.playing) player.pause();
    else player.play();
    reveal();
  }, [player, reveal]);

  // --- Progress bar ---------------------------------------------------------
  const barWidth = useRef(0);
  const timeAt = useCallback(
    (x: number) =>
      barWidth.current > 0
        ? Math.min(1, Math.max(0, x / barWidth.current)) * duration
        : 0,
    [duration],
  );
  // The responder is made once; it reads the latest callbacks through refs.
  const timeAtRef = useRef(timeAt);
  timeAtRef.current = timeAt;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) =>
        setScrubAt(timeAtRef.current(e.nativeEvent.locationX)),
      onPanResponderMove: (e) =>
        setScrubAt(timeAtRef.current(e.nativeEvent.locationX)),
      onPanResponderRelease: (e) => {
        player.currentTime = timeAtRef.current(e.nativeEvent.locationX);
        setScrubAt(null);
        revealRef.current();
      },
      onPanResponderTerminate: () => setScrubAt(null),
    }),
  ).current;
  useEffect(() => {
    if (scrubAt !== null && hideTimer.current) clearTimeout(hideTimer.current);
  }, [scrubAt]);

  const shownTime = scrubAt ?? currentTime;
  const fraction = duration > 0 ? Math.min(1, shownTime / duration) : 0;
  const chapterIndex = chapterIndexAt(nowPlaying.chapters, shownTime);
  const chapter = chapterIndex >= 0 ? nowPlaying.chapters[chapterIndex] : null;

  const notice = sponsor.notice;

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e: LayoutChangeEvent) => {
        width.current = e.nativeEvent.layout.width;
      }}
    >
      {/* The plain responder, not a Pressable: a quick double tap must count
          as two taps, and Pressable can drop the second while it finishes the
          first. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={visible ? "Hide controls" : "Show controls"}
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onResponderRelease={onSurfacePress}
      />

      {seekBubble ? (
        <View
          pointerEvents="none"
          style={[
            styles.bubble,
            seekBubble === "back" ? styles.bubbleLeft : styles.bubbleRight,
          ]}
        >
          <SymbolView
            name={seekBubble === "back" ? "gobackward.10" : "goforward.10"}
            tintColor="#fff"
            size={28}
          />
        </View>
      ) : null}

      {visible ? (
        <View style={styles.layer} pointerEvents="box-none">
          <View style={styles.dim} pointerEvents="none" />

          <View
            style={[styles.top, fullscreen && styles.topFull, sides]}
            pointerEvents="box-none"
          >
            <IconButton
              symbol="chevron.down"
              label="Minimize player"
              onPress={onMinimize}
            />
            <View style={styles.topRight}>
              <VideoAirPlayButton
                style={styles.airplay}
                tint="#fff"
                activeTint={BRAND}
              />
              <IconButton
                symbol="pip.enter"
                label="Picture in Picture"
                onPress={() => {
                  void viewRef.current?.startPictureInPicture();
                }}
              />
              <SettingsMenu player={player} live={live} />
            </View>
          </View>

          <View style={styles.center} pointerEvents="box-none">
            {!live ? (
              <IconButton
                symbol="gobackward.10"
                label="Back 10 seconds"
                size={30}
                onPress={() => {
                  seekBy(-SKIP_SECONDS);
                  reveal();
                }}
              />
            ) : null}
            {status === "loading" ? (
              <ActivityIndicator
                size="large"
                color="#fff"
                style={styles.play}
              />
            ) : (
              <IconButton
                symbol={isPlaying ? "pause.fill" : "play.fill"}
                label={isPlaying ? "Pause" : "Play"}
                size={40}
                style={styles.play}
                onPress={togglePlay}
              />
            )}
            {!live ? (
              <IconButton
                symbol="goforward.10"
                label="Forward 10 seconds"
                size={30}
                onPress={() => {
                  seekBy(SKIP_SECONDS);
                  reveal();
                }}
              />
            ) : null}
          </View>

          <View
            style={[styles.bottom, fullscreen && styles.bottomFull, sides]}
            pointerEvents="box-none"
          >
            <View style={styles.bottomRow} pointerEvents="box-none">
              {live ? (
                <View style={styles.liveBadge}>
                  <RNText style={styles.liveText}>LIVE</RNText>
                </View>
              ) : (
                <RNText style={styles.time}>
                  {formatTime(shownTime)}
                  <RNText style={styles.timeTotal}>
                    {"  /  "}
                    {formatTime(duration)}
                  </RNText>
                  {chapter ? (
                    <RNText style={styles.timeTotal}>
                      {"  ·  "}
                      {chapter.title}
                    </RNText>
                  ) : null}
                </RNText>
              )}
              {onToggleFullscreen ? (
                <IconButton
                  symbol={
                    fullscreen
                      ? "arrow.down.right.and.arrow.up.left"
                      : "arrow.up.left.and.arrow.down.right"
                  }
                  label={fullscreen ? "Exit full screen" : "Full screen"}
                  onPress={onToggleFullscreen}
                />
              ) : null}
            </View>
            {!live && duration > 0 ? (
              <View
                style={styles.barTouch}
                onLayout={(e) => {
                  barWidth.current = e.nativeEvent.layout.width;
                }}
                {...pan.panHandlers}
              >
                <View style={styles.track}>
                  {sponsor.segments.map((segment) => (
                    <View
                      key={segment.uuid}
                      style={[
                        styles.segment,
                        {
                          left: `${(segment.startSeconds / duration) * 100}%`,
                          width: `${Math.max(0.5, ((segment.endSeconds - segment.startSeconds) / duration) * 100)}%`,
                          backgroundColor: SEGMENT_COLORS[segment.category],
                        },
                      ]}
                    />
                  ))}
                  <View
                    style={[styles.fill, { width: `${fraction * 100}%` }]}
                  />
                  {nowPlaying.chapters.slice(1).map((c) => (
                    <View
                      key={c.startSeconds}
                      style={[
                        styles.chapterGap,
                        { left: `${(c.startSeconds / duration) * 100}%` },
                      ]}
                    />
                  ))}
                </View>
                <View
                  style={[
                    styles.knob,
                    scrubAt !== null && styles.knobActive,
                    { left: `${fraction * 100}%` },
                  ]}
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : !live && duration > 0 && !fullscreen ? (
        // Hidden controls still show how far along the video is, as YouTube's.
        <View style={styles.thinTrack} pointerEvents="none">
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
        </View>
      ) : null}

      {notice ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => actOnNotice(player)}
          style={[styles.notice, fullscreen && styles.noticeFull]}
        >
          <RNText style={styles.noticeText}>
            {notice.kind === "skipped"
              ? `Skipped ${notice.label.toLowerCase()}`
              : `Skip ${notice.label.toLowerCase()}`}
          </RNText>
          <RNText style={styles.noticeAction}>
            {notice.kind === "skipped" ? "Undo" : "Skip"}
          </RNText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Speed and captions, in a native menu (what Apple's controls had). */
function SettingsMenu({
  player,
  live,
}: {
  player: VideoPlayer;
  live: boolean;
}) {
  const { playbackRate } = useEvent(player, "playbackRateChange", {
    playbackRate: player.playbackRate,
    oldPlaybackRate: player.playbackRate,
  });
  const { availableSubtitleTracks } = useEvent(
    player,
    "availableSubtitleTracksChange",
    { availableSubtitleTracks: player.availableSubtitleTracks },
  );
  const { subtitleTrack } = useEvent(player, "subtitleTrackChange", {
    subtitleTrack: player.subtitleTrack,
  });
  return (
    <View style={styles.icon}>
      <Host matchContents>
        <Menu
          label={<Image systemName="gearshape.fill" color="white" size={20} />}
        >
          {!live ? (
            <Picker
              label="Speed"
              systemImage="gauge.with.dots.needle.67percent"
              selection={playbackRate}
              // A submenu showing the current value, not a list of speeds.
              modifiers={[pickerStyle("menu")]}
              onSelectionChange={(rate: number) => {
                // AVPlayer starts playing when its rate is set; a paused
                // video should stay paused.
                const wasPlaying = player.playing;
                player.playbackRate = rate;
                if (!wasPlaying) player.pause();
              }}
            >
              {SPEEDS.map((speed) => (
                <Text key={speed} modifiers={[tag(speed)]}>
                  {speed === 1 ? "Normal" : `${speed}×`}
                </Text>
              ))}
            </Picker>
          ) : null}
          {availableSubtitleTracks.length > 0 ? (
            <Picker
              label="Captions"
              systemImage="captions.bubble"
              selection={subtitleTrack ? trackKey(subtitleTrack) : "off"}
              modifiers={[pickerStyle("menu")]}
              onSelectionChange={(key: string) => {
                player.subtitleTrack =
                  availableSubtitleTracks.find((t) => trackKey(t) === key) ??
                  null;
              }}
            >
              <Text modifiers={[tag("off")]}>Off</Text>
              {availableSubtitleTracks.map((track) => (
                <Text key={trackKey(track)} modifiers={[tag(trackKey(track))]}>
                  {track.label || track.language || track.id}
                </Text>
              ))}
            </Picker>
          ) : null}
        </Menu>
      </Host>
    </View>
  );
}

function IconButton({
  symbol,
  label,
  onPress,
  size = 22,
  style,
}: {
  symbol: Parameters<typeof SymbolView>[0]["name"];
  label: string;
  onPress: () => void;
  size?: number;
  style?: object;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      style={[styles.icon, style]}
    >
      <SymbolView name={symbol} tintColor="#fff" size={size} />
    </Pressable>
  );
}

/** A caption track's identity in the menu (its id is optional). */
function trackKey(track: { id?: string; language?: string; label?: string }) {
  return track.id ?? `${track.language ?? ""}:${track.label ?? ""}`;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, justifyContent: "space-between" },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.38)" },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  topFull: { paddingHorizontal: 24, paddingTop: 16 },
  topRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  airplay: { width: 44, height: 44 },
  center: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 44,
  },
  play: { width: 64, height: 64 },
  bottom: { paddingHorizontal: 12, paddingBottom: 2 },
  bottomFull: { paddingHorizontal: 28, paddingBottom: 18 },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  time: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  timeTotal: { color: "rgba(255,255,255,0.7)", fontWeight: "400" },
  liveBadge: {
    backgroundColor: BRAND,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  liveText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  barTouch: { height: 28, justifyContent: "center" },
  track: {
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "rgba(255,255,255,0.3)",
    overflow: "hidden",
  },
  segment: { position: "absolute", top: 0, bottom: 0, opacity: 0.85 },
  fill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: BRAND,
  },
  chapterGap: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: "#000",
  },
  knob: {
    position: "absolute",
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
    backgroundColor: BRAND,
  },
  knobActive: { width: 18, height: 18, marginLeft: -9, borderRadius: 9 },
  thinTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  bubble: {
    position: "absolute",
    top: "50%",
    marginTop: -36,
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  bubbleLeft: { left: "14%" },
  bubbleRight: { right: "14%" },
  notice: {
    position: "absolute",
    left: 12,
    bottom: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(20,20,22,0.88)",
  },
  noticeFull: { left: 28, bottom: 64 },
  noticeText: { color: "#fff", fontSize: 14 },
  noticeAction: { color: BRAND, fontSize: 14, fontWeight: "700" },
});
