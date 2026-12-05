import { chapterIndexAt } from "@web/lib/video-chapters";
import { useEvent } from "expo";
import { Image as Thumbnail } from "expo-image";
import {
  VideoAirPlayButton,
  type VideoPlayer,
  type VideoView,
} from "expo-video";
import {
  type ReactNode,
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
  Platform,
  Pressable,
  Text as RNText,
  Share,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sym as SymbolView } from "@/components/sym";
import { getToken } from "@/lib/session";
import { trpc } from "@/lib/trpc";
import { GoogleCastButton, useCastCurrentVideo } from "@/player/google-cast";
import { PlayOnTvMenu, useOwnTubeTvs } from "@/player/play-on-tv";
import { Glyph, type GlyphName, Scrim } from "@/player/player-glyphs";
import { SettingsMenu } from "@/player/settings-menu";
import { actOnNotice, SEGMENT_COLORS, useSponsor } from "@/player/sponsor";
import { type NowPlaying, playNext, setAutoplayNext } from "@/player/store";

/** AirPlay: iPhone and iPad only (Android casts through the system). */
const AirPlay = Platform.OS === "ios" ? VideoAirPlayButton : () => null;

/** The controls hide this long after the last touch while playing. */
const HIDE_AFTER_MS = 3000;
/** Two taps within this are a double tap (seek), not two toggles. */
const DOUBLE_TAP_MS = 300;
/** Seconds a double tap, or the skip buttons, move. */
const SKIP_SECONDS = 10;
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
  variant,
  onMinimize,
  onToggleFullscreen,
}: {
  player: VideoPlayer;
  viewRef: RefObject<VideoView | null>;
  nowPlaying: NowPlaying;
  /**
   * inline: over the video at the top of the panel. landscape: the phone
   * sideways, the video edge to edge. immersive: the whole screen, the video
   * alone on black (swiped up), with YouTube's full-screen controls.
   */
  variant: "inline" | "landscape" | "immersive";
  /** Inline: to the mini player. Immersive: back to the panel. */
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
  const { muted } = useEvent(player, "mutedChange", {
    muted: player.muted,
    oldMuted: player.muted,
  });
  const { currentTime, bufferedPosition } = useEvent(player, "timeUpdate", {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: player.bufferedPosition,
  });
  const sponsor = useSponsor();
  const insets = useSafeAreaInsets();
  const fullscreen = variant === "landscape";
  const immersive = variant === "immersive";
  // Full screen, keep the controls clear of the notch, the rounded corners,
  // and the status bar, which iPadOS keeps showing.
  const sides = fullscreen
    ? {
        paddingLeft: Math.max(insets.left, 24),
        paddingRight: Math.max(insets.right, 24),
      }
    : null;
  const live = Boolean(nowPlaying.video.isLive);
  const duration = player.duration || nowPlaying.video.durationSeconds || 0;

  // Immersed, the video shows alone at first; a tap brings the controls.
  const [visible, setVisible] = useState(variant !== "immersive");
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const [seekBubble, setSeekBubble] = useState<"back" | "forward" | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);
  const width = useRef(0);
  // The player's box: the web's controls scale with it (its cqmin sizes).
  const [box, setBox] = useState({ width: 0, height: 0 });
  // The account's OwnTube TVs that are on, for Play on TV.
  const tvs = useOwnTubeTvs();
  const [tvMessage, setTvMessage] = useState<string | null>(null);
  const tvMessageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTvMessage = useCallback((message: string) => {
    setTvMessage(message);
    if (tvMessageTimer.current) clearTimeout(tvMessageTimer.current);
    tvMessageTimer.current = setTimeout(() => setTvMessage(null), 4000);
  }, []);
  // Google Cast: the current video plays on the receiver while connected.
  useCastCurrentVideo(player, nowPlaying, showTvMessage);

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
      for (const t of [hideTimer, tapTimer, bubbleTimer, tvMessageTimer]) {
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

  const progressBar =
    !live && duration > 0 ? (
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
          {bufferedPosition > 0 ? (
            <View
              style={[
                styles.buffered,
                { width: `${Math.min(1, bufferedPosition / duration) * 100}%` },
              ]}
            />
          ) : null}
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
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
        {/* The web's scrubber shows no knob until it's dragged; the
            immersive (YouTube-style) controls always do. */}
        {scrubAt !== null || immersive ? (
          <View
            style={[
              styles.knob,
              scrubAt !== null && styles.knobActive,
              { left: `${fraction * 100}%` },
            ]}
          />
        ) : null}
      </View>
    ) : null;

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e: LayoutChangeEvent) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        width.current = w;
        setBox((b) =>
          b.width === w && b.height === h ? b : { width: w, height: h },
        );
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

      {visible && immersive ? (
        <ImmersiveLayer
          player={player}
          nowPlaying={nowPlaying}
          isPlaying={isPlaying}
          loading={status === "loading"}
          shownTime={shownTime}
          duration={duration}
          chapterTitle={chapter?.title}
          progressBar={progressBar}
          onTogglePlay={togglePlay}
          onExit={onMinimize}
          onActivity={reveal}
        />
      ) : visible ? (
        <WebLayer
          player={player}
          viewRef={viewRef}
          nowPlaying={nowPlaying}
          fullscreen={fullscreen}
          box={box}
          isPlaying={isPlaying}
          loading={status === "loading"}
          muted={muted}
          shownTime={shownTime}
          duration={duration}
          chapterTitle={chapter?.title}
          progressBar={progressBar}
          sides={sides}
          topInset={fullscreen ? Math.max(insets.top, 8) : 0}
          bottomInset={fullscreen ? Math.max(insets.bottom, 8) : 0}
          onTogglePlay={togglePlay}
          onMinimize={onMinimize}
          onToggleFullscreen={onToggleFullscreen}
          onActivity={reveal}
          tvs={tvs}
          onSentToTv={showTvMessage}
        />
      ) : !live && duration > 0 && variant === "inline" ? (
        // Hidden controls still show how far along the video is, as YouTube's.
        <View style={styles.thinTrack} pointerEvents="none">
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
        </View>
      ) : null}

      {tvMessage ? (
        <View
          pointerEvents="none"
          style={[
            styles.notice,
            styles.tvMessage,
            fullscreen && styles.noticeFull,
          ]}
        >
          <RNText style={styles.noticeText}>{tvMessage}</RNText>
        </View>
      ) : null}

      {notice ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => actOnNotice(player)}
          style={[
            styles.notice,
            fullscreen && styles.noticeFull,
            // Above the immersive bottom controls (time, bar, actions).
            immersive && { left: 16, bottom: insets.bottom + 150 },
          ]}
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

/** The web player's sizes scale with its box: CSS clamp(min, pct·cqmin, max). */
function clampToBox(
  box: { width: number; height: number },
  min: number,
  pct: number,
  max: number,
) {
  const cqmin = Math.min(box.width, box.height);
  return Math.round(Math.min(max, Math.max(min, (cqmin * pct) / 100)));
}

/**
 * The web player's controls (player-chrome.tsx, as on a phone), over the
 * native video inline and with the phone sideways:
 *
 * - Top: a scrim with the title; the app's minimize in front of it.
 * - Middle, over a dimmed video: play/pause in a round button, with previous
 *   (the start) and next beside it when there's a next video.
 * - Bottom: a scrim, the progress bar, then mute and the time on the left;
 *   More (⋮: speed, captions), full screen, Picture in Picture and AirPlay on
 *   the right.
 */
function WebLayer({
  player,
  viewRef,
  nowPlaying,
  fullscreen,
  box,
  isPlaying,
  loading,
  muted,
  shownTime,
  duration,
  chapterTitle,
  progressBar,
  sides,
  topInset,
  bottomInset,
  onTogglePlay,
  onMinimize,
  onToggleFullscreen,
  onActivity,
  tvs,
  onSentToTv,
}: {
  player: VideoPlayer;
  viewRef: RefObject<VideoView | null>;
  nowPlaying: NowPlaying;
  fullscreen: boolean;
  box: { width: number; height: number };
  isPlaying: boolean;
  loading: boolean;
  muted: boolean;
  shownTime: number;
  duration: number;
  chapterTitle: string | undefined;
  progressBar: ReactNode;
  sides: StyleProp<ViewStyle>;
  topInset: number;
  bottomInset: number;
  onTogglePlay: () => void;
  onMinimize: () => void;
  onToggleFullscreen: (() => void) | null;
  onActivity: () => void;
  /** The account's OwnTube TVs that are on: Play on TV, beside AirPlay. */
  tvs: { deviceId: string; name: string }[];
  onSentToTv: (message: string) => void;
}) {
  const { video, upNext } = nowPlaying;
  const live = Boolean(video.isLive);
  const next = live ? undefined : upNext[0];
  const act = (action: () => void) => () => {
    action();
    onActivity();
  };
  // TouchTransport's sizes: play clamp(3.5rem, 16cqmin, 6rem), the side
  // buttons clamp(2.75rem, 11cqmin, 4rem), apart by clamp(1.5rem, 9cqmin, 4rem).
  const playSize = clampToBox(box, 56, 16, 96);
  const sideSize = clampToBox(box, 44, 11, 64);
  const gap = clampToBox(box, 24, 9, 64);

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <View style={styles.webDim} pointerEvents="none" />

      <View
        style={[
          styles.webTop,
          { height: 80 + topInset, paddingTop: 4 + topInset },
          sides,
        ]}
        pointerEvents="box-none"
      >
        <Scrim from="top" opacity={0.55} />
        <View style={styles.webTopRow} pointerEvents="box-none">
          <WebButton
            glyph="minimize"
            size={28}
            label="Minimize player"
            onPress={onMinimize}
          />
          <RNText style={styles.webTitle} numberOfLines={1}>
            {video.title}
          </RNText>
        </View>
      </View>

      <View style={[styles.center, { gap }]} pointerEvents="box-none">
        {next ? (
          <WebRoundButton
            glyph="previous"
            size={sideSize}
            background="rgba(0,0,0,0.3)"
            label="Back to the start"
            onPress={act(() => {
              player.currentTime = 0;
            })}
          />
        ) : null}
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#fff"
            style={{ width: playSize, height: playSize }}
          />
        ) : (
          <WebRoundButton
            glyph={isPlaying ? "pause" : "play"}
            size={playSize}
            background="rgba(0,0,0,0.4)"
            label={isPlaying ? "Pause" : "Play"}
            onPress={onTogglePlay}
          />
        )}
        {next ? (
          <WebRoundButton
            glyph="next"
            size={sideSize}
            background="rgba(0,0,0,0.3)"
            label={`Next: ${next.title}`}
            onPress={() => playNext(next, { present: false })}
          />
        ) : null}
      </View>

      <View
        style={[styles.webBottom, { paddingBottom: 6 + bottomInset }, sides]}
        pointerEvents="box-none"
      >
        <Scrim from="bottom" opacity={0.78} />
        {progressBar}
        <View style={styles.webRow} pointerEvents="box-none">
          <WebButton
            glyph={muted ? "muted" : "volume"}
            size={24}
            label={muted ? "Unmute" : "Mute"}
            onPress={act(() => {
              player.muted = !muted;
            })}
          />
          {live ? (
            <View style={styles.webLive}>
              <RNText style={styles.webLiveText}>LIVE</RNText>
            </View>
          ) : (
            <RNText style={styles.webTime} numberOfLines={1}>
              {formatTime(shownTime)} / {formatTime(duration)}
              {chapterTitle ? (
                <RNText style={styles.webChapter}> · {chapterTitle}</RNText>
              ) : null}
            </RNText>
          )}
          <View style={styles.webRight} pointerEvents="box-none">
            <SettingsMenu
              player={player}
              live={live}
              trigger="more"
              size={36}
            />
            {onToggleFullscreen ? (
              <WebButton
                glyph={fullscreen ? "exitFullscreen" : "fullscreen"}
                size={24}
                label={fullscreen ? "Exit full screen" : "Full screen"}
                onPress={onToggleFullscreen}
              />
            ) : null}
            <WebButton
              glyph="pip"
              size={20}
              label="Picture in Picture"
              onPress={() => {
                void viewRef.current?.startPictureInPicture();
              }}
            />
            {tvs.length > 0 ? (
              <PlayOnTvMenu
                tvs={tvs}
                player={player}
                videoId={video.videoId}
                onSent={onSentToTv}
              />
            ) : null}
            <GoogleCastButton />
            <AirPlay style={styles.webAirplay} tint="#fff" activeTint={BRAND} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** A bottom-row or top-row button: the web's h-9 w-9 with its icon. */
function WebButton({
  glyph,
  size,
  label,
  onPress,
}: {
  glyph: GlyphName;
  size: number;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={styles.webButton}
    >
      <Glyph name={glyph} size={size} />
    </Pressable>
  );
}

/** TouchTransport's round buttons: a dark disc, its icon about half of it. */
function WebRoundButton({
  glyph,
  size,
  background,
  label,
  onPress,
}: {
  glyph: GlyphName;
  size: number;
  background: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.webRound,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <View style={glyph === "play" ? { marginLeft: size * 0.06 } : null}>
        <Glyph
          name={glyph}
          size={Math.round(size * (glyph === "play" ? 0.55 : 0.5))}
        />
      </View>
    </Pressable>
  );
}

/**
 * YouTube's full-screen controls, for the video alone on black (swiped up
 * from the panel): over the whole screen, with the video centred behind.
 *
 * - Top: Autoplay, AirPlay, captions and settings; the title and channel.
 * - Middle: previous (back to the start), play/pause, next (Up next).
 * - Bottom: the time and the current chapter, the exit button, the progress
 *   bar, then the video's actions and the next video's thumbnail.
 */
function ImmersiveLayer({
  player,
  nowPlaying,
  isPlaying,
  loading,
  shownTime,
  duration,
  chapterTitle,
  progressBar,
  onTogglePlay,
  onExit,
  onActivity,
}: {
  player: VideoPlayer;
  nowPlaying: NowPlaying;
  isPlaying: boolean;
  loading: boolean;
  shownTime: number;
  duration: number;
  chapterTitle: string | undefined;
  progressBar: ReactNode;
  onTogglePlay: () => void;
  onExit: () => void;
  onActivity: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { video, upNext, autoplayNext } = nowPlaying;
  const live = Boolean(video.isLive);
  const next = upNext[0];
  const { availableSubtitleTracks } = useEvent(
    player,
    "availableSubtitleTracksChange",
    { availableSubtitleTracks: player.availableSubtitleTracks },
  );
  const { subtitleTrack } = useEvent(player, "subtitleTrackChange", {
    subtitleTrack: player.subtitleTrack,
  });
  const act = (action: () => void) => () => {
    action();
    onActivity();
  };

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <View style={styles.dim} pointerEvents="none" />

      <View
        style={[styles.immersiveTop, { paddingTop: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <View style={styles.immersiveButtons} pointerEvents="box-none">
          <AutoplaySwitch
            on={autoplayNext}
            onToggle={act(() => setAutoplayNext(!autoplayNext))}
          />
          <AirPlay style={styles.airplay} tint="#fff" activeTint={BRAND} />
          {availableSubtitleTracks.length > 0 ? (
            <IconButton
              symbol={
                subtitleTrack ? "captions.bubble.fill" : "captions.bubble"
              }
              label={subtitleTrack ? "Captions off" : "Captions on"}
              onPress={act(() => {
                player.subtitleTrack = subtitleTrack
                  ? null
                  : (availableSubtitleTracks[0] ?? null);
              })}
            />
          ) : null}
          <SettingsMenu player={player} live={live} />
        </View>
        <View style={styles.immersiveTitles} pointerEvents="none">
          <RNText style={styles.immersiveTitle} numberOfLines={2}>
            {video.title}
          </RNText>
          {video.channelName ? (
            <RNText style={styles.immersiveChannel} numberOfLines={1}>
              {video.channelName}
            </RNText>
          ) : null}
        </View>
      </View>

      <View style={styles.center} pointerEvents="box-none">
        {!live ? (
          <IconButton
            symbol="backward.end.fill"
            label="Back to the start"
            size={22}
            style={styles.roundSmall}
            onPress={act(() => {
              player.currentTime = 0;
            })}
          />
        ) : null}
        {loading ? (
          <ActivityIndicator size="large" color="#fff" style={styles.round} />
        ) : (
          <IconButton
            symbol={isPlaying ? "pause.fill" : "play.fill"}
            label={isPlaying ? "Pause" : "Play"}
            size={34}
            style={styles.round}
            onPress={onTogglePlay}
          />
        )}
        <IconButton
          symbol="forward.end.fill"
          label="Next video"
          size={22}
          style={[styles.roundSmall, !next && styles.disabled]}
          onPress={() => {
            if (next) playNext(next, { present: false });
          }}
        />
      </View>

      <View
        style={[styles.immersiveBottom, { paddingBottom: insets.bottom + 8 }]}
        pointerEvents="box-none"
      >
        <View style={styles.bottomRow} pointerEvents="box-none">
          <View style={styles.pills} pointerEvents="none">
            {live ? (
              <View style={styles.liveBadge}>
                <RNText style={styles.liveText}>LIVE</RNText>
              </View>
            ) : (
              <View style={styles.pill}>
                <RNText style={styles.time}>
                  {formatTime(shownTime)}
                  <RNText style={styles.timeTotal}>
                    {" / "}
                    {formatTime(duration)}
                  </RNText>
                </RNText>
              </View>
            )}
            {chapterTitle ? (
              <View style={[styles.pill, styles.chapterPill]}>
                <RNText style={styles.time} numberOfLines={1}>
                  {chapterTitle}
                </RNText>
              </View>
            ) : null}
          </View>
          <IconButton
            symbol="arrow.down.right.and.arrow.up.left"
            label="Exit full screen"
            style={styles.roundExit}
            onPress={onExit}
          />
        </View>
        {progressBar}
        <View style={styles.bottomRow} pointerEvents="box-none">
          <VideoActions
            videoId={video.videoId}
            title={video.title}
            onComments={onExit}
          />
          {next ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Next: ${next.title}`}
              onPress={() => playNext(next, { present: false })}
              style={styles.nextBox}
            >
              {next.thumbnailUrl ? (
                <Thumbnail
                  source={next.thumbnailUrl}
                  style={styles.nextThumb}
                  contentFit="cover"
                />
              ) : null}
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** YouTube's Autoplay switch: the knob shows play when it's on. */
function AutoplaySwitch({
  on,
  onToggle,
}: {
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Autoplay"
      accessibilityState={{ checked: on }}
      onPress={onToggle}
      style={styles.switchTrack}
    >
      <View
        style={[styles.switchKnob, on ? styles.switchOn : styles.switchOff]}
      >
        <SymbolView
          name={on ? "play.fill" : "pause.fill"}
          tintColor={on ? "#0f0f0f" : "#fff"}
          size={12}
        />
      </View>
    </Pressable>
  );
}

type Interaction = "like" | "dislike" | "save";

/**
 * Like, dislike, comments, save and share, in one pill. The marks are the
 * account's (interactions, as the web's buttons); signed out they're left
 * out, and comments and share remain.
 */
function VideoActions({
  videoId,
  title,
  onComments,
}: {
  videoId: string;
  title: string;
  onComments: () => void;
}) {
  const [marks, setMarks] = useState<Record<Interaction, boolean> | null>(null);
  useEffect(() => {
    let cancelled = false;
    setMarks(null);
    void getToken().then(async (token) => {
      if (!token) return;
      const state = await trpc.interactions.state
        .query({ videoId })
        .catch(() => null);
      if (!cancelled && state) setMarks(state);
    });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const toggle = (type: Interaction) => {
    if (!marks) return;
    const active = !marks[type];
    const next = { ...marks, [type]: active };
    // A like and a dislike exclude each other.
    if (active && type === "like") next.dislike = false;
    if (active && type === "dislike") next.like = false;
    const previous = marks;
    setMarks(next);
    const changes = (Object.keys(next) as Interaction[]).filter(
      (key) => next[key] !== previous[key],
    );
    void Promise.all(
      changes.map((key) =>
        trpc.interactions.set.mutate({
          videoId,
          type: key,
          active: next[key],
          title,
        }),
      ),
    ).catch(() => setMarks(previous));
  };

  return (
    <View style={styles.actions}>
      {marks ? (
        <>
          <IconButton
            symbol={marks.like ? "hand.thumbsup.fill" : "hand.thumbsup"}
            label={marks.like ? "Remove like" : "Like"}
            onPress={() => toggle("like")}
          />
          <IconButton
            symbol={marks.dislike ? "hand.thumbsdown.fill" : "hand.thumbsdown"}
            label={marks.dislike ? "Remove dislike" : "Dislike"}
            onPress={() => toggle("dislike")}
          />
        </>
      ) : null}
      <IconButton symbol="text.bubble" label="Comments" onPress={onComments} />
      {marks ? (
        <IconButton
          symbol={marks.save ? "bookmark.fill" : "bookmark"}
          label={marks.save ? "Remove from saved" : "Save"}
          onPress={() => toggle("save")}
        />
      ) : null}
      <IconButton
        symbol="square.and.arrow.up"
        label="Share"
        onPress={() =>
          void Share.share({
            url: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
          })
        }
      />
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
  style?: StyleProp<ViewStyle>;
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

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, justifyContent: "space-between" },
  // --- The web player's look (WebLayer) ---
  webDim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.35)" },
  webTop: { paddingHorizontal: 8 },
  webTopRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  webTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  webBottom: { paddingHorizontal: 12, paddingTop: 36 },
  webRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  webRight: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
  },
  webButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  webAirplay: { width: 36, height: 36 },
  webRound: { alignItems: "center", justifyContent: "center" },
  webTime: {
    flexShrink: 1,
    marginLeft: 4,
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontFamily: "Menlo",
    fontVariant: ["tabular-nums"],
  },
  webChapter: { fontFamily: undefined },
  webLive: {
    marginLeft: 4,
    backgroundColor: BRAND,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  webLiveText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.38)" },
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
  // The web's scrubber: a 4 px rounded track, buffered and played over it.
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
  },
  buffered: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.4)",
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
  // Above the bottom row and scrubber.
  tvMessage: { bottom: 84 },
  immersiveTop: { paddingHorizontal: 16, gap: 18 },
  immersiveButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
  },
  immersiveTitles: { paddingHorizontal: 8, gap: 4 },
  immersiveTitle: { color: "#fff", fontSize: 19, fontWeight: "700" },
  immersiveChannel: { color: "rgba(255,255,255,0.7)", fontSize: 14 },
  round: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  roundSmall: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  roundExit: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(40,40,40,0.9)",
  },
  disabled: { opacity: 0.35 },
  immersiveBottom: { paddingHorizontal: 12, gap: 6 },
  pills: { flexDirection: "row", gap: 6, flexShrink: 1 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "rgba(40,40,40,0.9)",
  },
  chapterPill: { flexShrink: 1 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    borderRadius: 28,
    backgroundColor: "rgba(40,40,40,0.9)",
  },
  nextBox: {
    padding: 6,
    borderRadius: 28,
    backgroundColor: "rgba(40,40,40,0.9)",
  },
  nextThumb: { width: 84, height: 47, borderRadius: 10 },
  switchTrack: {
    width: 52,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    paddingHorizontal: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  switchKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  switchOn: { alignSelf: "flex-end", backgroundColor: "#fff" },
  switchOff: { alignSelf: "flex-start", backgroundColor: "#606060" },
  noticeText: { color: "#fff", fontSize: 14 },
  noticeAction: { color: BRAND, fontSize: 14, fontWeight: "700" },
});
