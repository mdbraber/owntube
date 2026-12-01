import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  AppState,
  BackHandler,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  pageRouteOf,
  WebPageView,
  watchTarget,
  webPathOf,
} from "@/components/web-screen";
import { getCurrentTab } from "@/lib/current-tab";
import { TAB_BAR_HEIGHT } from "@/lib/layout";
import {
  allowRotation,
  enterLandscape,
  exitLandscape,
  isPhone,
  lockToPortrait,
} from "@/lib/orientation";
import { PlayerChrome } from "@/player/chrome";
import { MiniControls } from "@/player/mini-player";
import {
  applyPageHints,
  getPlayer,
  getPlayerMode,
  type NowPlaying,
  noteInteraction,
  openVideo,
  type PlayerMode,
  resumeAfterIdle,
  retryPlayback,
  setPlayerMode,
  stopPlayback,
  useNowPlaying,
  usePlayerMode,
} from "@/player/store";
import { QueueSection, UpNextColumn } from "@/player/up-next";

/** The native Up next column of a wide panel (iPad). */
const COLUMN_WIDTH = 380;
/** From this width the panel splits into the video side and Up next. */
const WIDE_FROM = 1000;
/** The mini player's share of the phone's width (YouTube's is about half). */
const MINI_SHARE = 0.5;
const MINI_WIDTH_IPAD = 340;
const MINI_MARGIN = 8;
const MINI_RADIUS = 10;
/** How far a swipe must go (or how fast) to change the player's mode. */
const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 0.8;
/** The distance over which a swipe up fades the page out. */
const IMMERSE_DISTANCE = 300;

const SPRING = { useNativeDriver: true, bounciness: 0, speed: 18 } as const;
/** Room left for a screen's navigation bar above a mini player at the top. */
const TOP_CLEARANCE = 44;
/** How far ahead (ms) a fling of the mini player counts towards a corner. */
const FLING_LOOKAHEAD = 120;
/**
 * Flung so far that its middle would land past the side or bottom edge of
 * the screen this far ahead (ms): the mini player is swiped away and the
 * video stops (as YouTube's). Further than to a corner, so a quick move to
 * another corner never closes it.
 */
const DISMISS_LOOKAHEAD = 250;
/** And it has to have moved at least this far, not just been flicked. */
const DISMISS_MIN_DRAG = 40;

/** Where the mini player sits; kept for the next video, as YouTube does. */
type Corner = { left: boolean; top: boolean };
let miniCorner: Corner = { left: false, top: false };

/**
 * The player, YouTube-style, floating over the tabs instead of a sheet. One
 * video view moves between three ways of showing it:
 *
 * - expanded: the video on top, under our controls (player/chrome), and the
 *   video's web page below it (title, actions, comments, related videos).
 *   The queue shows only while playing from it.
 * - mini: the video in a small window above the tab bar, bottom right, with
 *   play/pause and close; tap it to expand. Dragging the video down gets
 *   here, and so does opening another page (a channel) from the panel.
 * - immersive: swipe the video up and it's alone on black, centred, with
 *   the full-screen controls (actions, Up next); swipe down to go back.
 *
 * Turning an iPhone sideways (or the full-screen button) shows the video
 * edge to edge. iPad gets the wide layout: the video and its page on the
 * left, Up next in a native column on the right.
 */
export function PlayerOverlay() {
  const nowPlaying = useNowPlaying();
  return nowPlaying ? <PlayerSurface nowPlaying={nowPlaying} /> : null;
}

function PlayerSurface({ nowPlaying }: { nowPlaying: NowPlaying }) {
  const mode = usePlayerMode();
  const player = getPlayer();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscapePhone = isPhone && width > height;
  const wide = !isPhone && width >= WIDE_FROM;
  // iPad's full screen (the button): the video fills the screen, either way
  // up. On the phone, full screen is the phone turned sideways.
  const [padFullscreen, setPadFullscreen] = useState(false);
  const fullScreen = landscapePhone || (padFullscreen && mode !== "mini");
  const viewRef = useRef<VideoView>(null);

  // Back in the app, Picture in Picture hands the video back to the player
  // (as YouTube's): the PiP window only plays while you're elsewhere.
  const inPip = useRef(false);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active" && inPip.current) {
        void viewRef.current?.stopPictureInPicture();
      }
    });
    return () => subscription.remove();
  }, []);

  // Only the full player turns with the phone; browsing stays portrait.
  useEffect(() => {
    if (mode === "mini") {
      lockToPortrait();
      setPadFullscreen(false);
    } else allowRotation();
  }, [mode]);
  useEffect(() => lockToPortrait, []);

  // Where the video sits when expanded, in the mini player, and immersed.
  // Sideways (iPhone) it fills the screen. One style shape for every case:
  // native-driven transforms stay on the view, so they are zeroed instead of
  // dropped.
  const frame = fullScreen
    ? { x: 0, y: 0, w: width, h: height }
    : wide
      ? {
          x: 0,
          y: insets.top,
          w: width - COLUMN_WIDTH,
          h: Math.min(((width - COLUMN_WIDTH) * 9) / 16, height * 0.62),
        }
      : { x: 0, y: insets.top, w: width, h: (width * 9) / 16 };
  const miniW = isPhone ? Math.round(width * MINI_SHARE) : MINI_WIDTH_IPAD;
  const miniH = (miniW * 9) / 16;
  const mini = {
    x: width - miniW - MINI_MARGIN,
    y: height - insets.bottom - TAB_BAR_HEIGHT - miniH - MINI_MARGIN,
    w: miniW,
    h: miniH,
  };
  const miniScale = mini.w / frame.w;
  // The mini player's corner, as an offset from the bottom right one.
  const cornerOffset = useCallback(
    (corner: Corner) => ({
      x: corner.left ? -(width - miniW - 2 * MINI_MARGIN) : 0,
      y: corner.top ? -(mini.y - insets.top - TOP_CLEARANCE - MINI_MARGIN) : 0,
    }),
    [width, miniW, mini.y, insets.top],
  );
  const offsetX = useRef(
    new Animated.Value(cornerOffset(miniCorner).x),
  ).current;
  const offsetY = useRef(
    new Animated.Value(cornerOffset(miniCorner).y),
  ).current;
  useEffect(() => {
    const { x, y } = cornerOffset(miniCorner);
    offsetX.setValue(x);
    offsetY.setValue(y);
  }, [cornerOffset, offsetX, offsetY]);
  const miniDX = mini.x + mini.w / 2 - (frame.x + frame.w / 2);
  const miniDY = mini.y + mini.h / 2 - (frame.y + frame.h / 2);
  const immersedDY = fullScreen ? 0 : (height - frame.h) / 2 - frame.y;

  // 0 = expanded, 1 = mini; 0 = with its page, 1 = immersed. The first open
  // grows out of the mini player's corner.
  const toMini = useRef(new Animated.Value(1)).current;
  const toImmersed = useRef(new Animated.Value(0)).current;
  const settle = useCallback(
    (target: PlayerMode) => {
      Animated.parallel([
        Animated.spring(toMini, {
          ...SPRING,
          toValue: target === "mini" ? 1 : 0,
        }),
        Animated.spring(toImmersed, {
          ...SPRING,
          toValue: target === "immersive" ? 1 : 0,
        }),
      ]).start();
    },
    [toMini, toImmersed],
  );
  useEffect(() => settle(mode), [mode, settle]);

  // Leaving the full player for the mini one turns the phone back upright.
  const minimize = useCallback(() => {
    if (landscapePhone) exitLandscape();
    setPadFullscreen(false);
    setPlayerMode("mini");
  }, [landscapePhone]);

  // Android's Back: the open player (or the video alone) goes down to the
  // mini player first, as in YouTube's app; then Back is the page's.
  useEffect(() => {
    if (mode === "mini") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (mode === "immersive") setPlayerMode("expanded");
      else minimize();
      return true;
    });
    return () => sub.remove();
  }, [mode, minimize]);

  // Vertical swipes on the video: down to the mini player, up to the video
  // alone; down again from there. Horizontal drags (the progress bar) and
  // taps stay with the controls.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          getPlayerMode() !== "mini" &&
          !fullScreen &&
          Math.abs(g.dy) > 12 &&
          Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderGrant: noteInteraction,
        onPanResponderMove: (_, g) => {
          const current = getPlayerMode();
          if (current === "expanded") {
            if (g.dy > 0) {
              toMini.setValue(Math.min(1, g.dy / Math.max(1, miniDY)));
            } else if (!wide) {
              toImmersed.setValue(Math.min(1, -g.dy / IMMERSE_DISTANCE));
            }
          } else if (current === "immersive" && g.dy > 0) {
            toImmersed.setValue(Math.max(0, 1 - g.dy / IMMERSE_DISTANCE));
          }
        },
        onPanResponderRelease: (_, g) => {
          const current = getPlayerMode();
          let next: PlayerMode = current;
          const down = g.dy > SWIPE_DISTANCE || g.vy > SWIPE_VELOCITY;
          const up = g.dy < -SWIPE_DISTANCE || g.vy < -SWIPE_VELOCITY;
          if (current === "expanded") {
            if (g.dy > 0 && down) next = "mini";
            else if (g.dy < 0 && up && !wide) next = "immersive";
          } else if (current === "immersive" && down) {
            next = "expanded";
          }
          if (next === current) settle(current);
          else setPlayerMode(next);
        },
        onPanResponderTerminate: () => settle(getPlayerMode()),
      }),
    [fullScreen, wide, miniDY, toMini, toImmersed, settle],
  );

  // The mini player moves with a drag and snaps to the nearest corner (a
  // fling counts towards where it was going); flung off the side or the
  // bottom of the screen, it closes. A tap still opens it.
  const miniPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
        onPanResponderGrant: noteInteraction,
        onPanResponderMove: (_, g) => {
          const start = cornerOffset(miniCorner);
          offsetX.setValue(start.x + g.dx);
          offsetY.setValue(start.y + g.dy);
        },
        onPanResponderRelease: (_, g) => {
          const start = cornerOffset(miniCorner);
          const flungX =
            mini.x + mini.w / 2 + start.x + g.dx + g.vx * DISMISS_LOOKAHEAD;
          const flungY =
            mini.y + mini.h / 2 + start.y + g.dy + g.vy * DISMISS_LOOKAHEAD;
          const moved = Math.max(Math.abs(g.dx), Math.abs(g.dy));
          if (
            moved >= DISMISS_MIN_DRAG &&
            (flungX < 0 || flungX > width || flungY > height)
          ) {
            // Off the screen the way it was going, then stop.
            // (A slow drag past the edge goes on the way it was dragged.)
            const away = Math.max(width, height);
            const fast = Math.hypot(g.vx, g.vy) > 0.1;
            const dirX = fast ? g.vx : g.dx;
            const dirY = fast ? g.vy : g.dy;
            const length = Math.hypot(dirX, dirY) || 1;
            Animated.parallel([
              Animated.timing(offsetX, {
                toValue: start.x + g.dx + (dirX / length) * away,
                duration: 180,
                useNativeDriver: true,
              }),
              Animated.timing(offsetY, {
                toValue: start.y + g.dy + (dirY / length) * away,
                duration: 180,
                useNativeDriver: true,
              }),
            ]).start(() => {
              stopPlayback();
              const corner = cornerOffset(miniCorner);
              offsetX.setValue(corner.x);
              offsetY.setValue(corner.y);
            });
            return;
          }
          const centerX =
            mini.x + mini.w / 2 + start.x + g.dx + g.vx * FLING_LOOKAHEAD;
          const centerY =
            mini.y + mini.h / 2 + start.y + g.dy + g.vy * FLING_LOOKAHEAD;
          miniCorner = { left: centerX < width / 2, top: centerY < height / 2 };
          const target = cornerOffset(miniCorner);
          Animated.parallel([
            Animated.spring(offsetX, { ...SPRING, toValue: target.x }),
            Animated.spring(offsetY, { ...SPRING, toValue: target.y }),
          ]).start();
        },
        onPanResponderTerminate: () => {
          const target = cornerOffset(miniCorner);
          Animated.parallel([
            Animated.spring(offsetX, { ...SPRING, toValue: target.x }),
            Animated.spring(offsetY, { ...SPRING, toValue: target.y }),
          ]).start();
        },
      }),
    [
      cornerOffset,
      offsetX,
      offsetY,
      mini.x,
      mini.y,
      mini.w,
      mini.h,
      width,
      height,
    ],
  );

  // A link in the video's page: another video replaces this one in place;
  // any other page (a channel…) opens in the tab you were browsing, and the
  // video carries on in the mini player.
  const onNavigate = useCallback(
    (url: string) => {
      const video = watchTarget(url);
      if (video) {
        openVideo(video, { present: false });
        return;
      }
      minimize();
      router.push({
        pathname: pageRouteOf(getCurrentTab()) as never,
        params: { path: webPathOf(url) },
      });
    },
    [minimize],
  );

  const { video, error, idleStopped } = nowPlaying;
  const expanded = mode === "expanded";
  const immersed = mode === "immersive" && !fullScreen;

  const videoStyle = [
    {
      position: "absolute" as const,
      left: frame.x,
      top: frame.y,
      width: frame.w,
      height: frame.h,
      borderRadius: mode === "mini" ? MINI_RADIUS / miniScale : 0,
      transform: [
        {
          // Towards the mini player's corner, as far as it has shrunk.
          translateX: Animated.multiply(toMini, Animated.add(offsetX, miniDX)),
        },
        {
          translateY: Animated.add(
            Animated.multiply(toMini, Animated.add(offsetY, miniDY)),
            toImmersed.interpolate({
              inputRange: [0, 1],
              outputRange: [0, immersedDY],
            }),
          ),
        },
        {
          scale: toMini.interpolate({
            inputRange: [0, 1],
            outputRange: [1, miniScale],
          }),
        },
      ],
    },
  ];

  // The page (and the black behind the player) fade as the video leaves.
  const pageOpacity = Animated.multiply(
    toMini.interpolate({
      inputRange: [0, 0.5],
      outputRange: [1, 0],
      extrapolate: "clamp",
    }),
    toImmersed.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
  );
  const pageShift = toMini.interpolate({
    inputRange: [0, 1],
    outputRange: [0, miniDY],
  });
  const backdropOpacity = toMini.interpolate({
    inputRange: [0, 0.7],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

  const errorRow = error ? (
    <View style={styles.messageRow}>
      <Text style={styles.error}>{error}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={retryPlayback}
        style={styles.action}
      >
        <Text style={styles.actionLabel}>Try again</Text>
      </Pressable>
    </View>
  ) : null;
  // "Still watching?": the live stream was unloaded after hours untouched.
  const idleRow = idleStopped ? (
    <View style={styles.messageRow}>
      <Text style={styles.idle}>Still watching?</Text>
      <Pressable
        accessibilityRole="button"
        onPress={resumeAfterIdle}
        style={styles.action}
      >
        <Text style={styles.actionLabel}>Continue watching</Text>
      </Pressable>
    </View>
  ) : null;

  // The video's web page without its own player: it reports title, artwork
  // and the resume position (`play`). Wide panels show Up next natively, so
  // the page leaves it out. It stays mounted in the mini player, so going
  // back keeps its scroll.
  const panelMode = wide ? "side" : "1";
  const pageTop = frame.y + frame.h;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onTouchStart={noteInteraction}
    >
      {/* Light on the player's black; the page's own colours in the mini
          player. The app sets it (not each view controller): the video view
          would hide it otherwise (UIViewControllerBasedStatusBarAppearance). */}
      <StatusBar
        style={mode === "mini" ? "auto" : "light"}
        hidden={mode !== "mini" && (immersed || fullScreen)}
      />
      <Animated.View
        pointerEvents={mode === "mini" ? "none" : "auto"}
        style={[styles.backdrop, { opacity: backdropOpacity }]}
      />

      {/* Hidden, not unmounted, in full screen: the page keeps its place. */}
      <Animated.View
        pointerEvents={expanded ? "box-none" : "none"}
        style={[
          styles.page,
          {
            top: pageTop,
            right: wide ? COLUMN_WIDTH : 0,
            paddingBottom: wide ? 0 : insets.bottom,
            opacity: pageOpacity,
            transform: [{ translateY: pageShift }],
          },
          fullScreen && styles.hidden,
        ]}
      >
        {errorRow}
        {idleRow}
        {wide ? null : <QueueSection nowPlaying={nowPlaying} />}
        <View style={styles.fill}>
          <WebPageView
            key={`${video.videoId}:${panelMode}`}
            path={`/watch?v=${encodeURIComponent(video.videoId)}&panel=${panelMode}`}
            onNavigate={onNavigate}
            onPlay={applyPageHints}
          />
        </View>
      </Animated.View>

      {wide && !fullScreen ? (
        <Animated.View
          pointerEvents={expanded ? "auto" : "none"}
          style={[
            styles.column,
            {
              top: insets.top,
              paddingBottom: insets.bottom,
              opacity: pageOpacity,
            },
          ]}
        >
          <UpNextColumn nowPlaying={nowPlaying} />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[styles.video, videoStyle]}
        pointerEvents={mode === "mini" ? "none" : "auto"}
        {...pan.panHandlers}
      >
        <VideoView
          ref={viewRef}
          player={player}
          style={styles.fill}
          nativeControls={false}
          contentFit="contain"
          allowsPictureInPicture
          startsPictureInPictureAutomatically
          onPictureInPictureStart={() => {
            inPip.current = true;
          }}
          onPictureInPictureStop={() => {
            inPip.current = false;
          }}
          // Its Live Text button would sit on our controls when paused.
          allowsVideoFrameAnalysis={false}
        />
        {expanded || fullScreen ? (
          <PlayerChrome
            player={player}
            viewRef={viewRef}
            nowPlaying={nowPlaying}
            variant={fullScreen ? "landscape" : "inline"}
            onMinimize={minimize}
            // Full screen on the phone is the phone turned sideways (as
            // YouTube's): the button turns it, and turning the phone does the
            // same. On iPad the video fills the screen as it's held.
            onToggleFullscreen={
              isPhone
                ? landscapePhone
                  ? exitLandscape
                  : enterLandscape
                : () => setPadFullscreen((on) => !on)
            }
          />
        ) : null}
      </Animated.View>

      {immersed ? (
        <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
          <PlayerChrome
            player={player}
            viewRef={viewRef}
            nowPlaying={nowPlaying}
            variant="immersive"
            onMinimize={() => setPlayerMode("expanded")}
            onToggleFullscreen={
              isPhone
                ? enterLandscape
                : () => {
                    setPadFullscreen(true);
                    setPlayerMode("expanded");
                  }
            }
          />
        </View>
      ) : null}

      {mode === "mini" ? (
        <MiniControls
          frame={mini}
          offset={{ x: offsetX, y: offsetY }}
          panHandlers={miniPan.panHandlers}
          radius={MINI_RADIUS}
          nowPlaying={nowPlaying}
          onExpand={() => setPlayerMode("expanded")}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "#000" },
  page: { position: "absolute", left: 0, bottom: 0 },
  column: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: COLUMN_WIDTH,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: "rgba(255,255,255,0.12)",
  },
  video: { backgroundColor: "#000", overflow: "hidden" },
  hidden: { opacity: 0 },
  fill: { flex: 1, backgroundColor: "#000" },
  messageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#000",
  },
  error: { color: "#ff6b81", fontSize: 15, flex: 1 },
  idle: { color: "#fff", fontSize: 15, flex: 1 },
  action: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  actionLabel: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
