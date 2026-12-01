import { useEvent } from "expo";
import {
  Animated,
  type GestureResponderHandlers,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Sym as SymbolView } from "@/components/sym";
import {
  getPlayer,
  type NowPlaying,
  noteInteraction,
  resumeAfterIdle,
  stopPlayback,
} from "@/player/store";

const BRAND = "#f23662";

/**
 * The mini player's controls, YouTube-style: drawn over the video where the
 * player shrank to (a corner, bottom right at first; see player/overlay).
 * Drag it to another corner.
 * Tap to open the player again; pause or play, and close, in place. A thin
 * line along the bottom shows how far along the video is.
 */
export function MiniControls({
  frame,
  offset,
  panHandlers,
  radius,
  nowPlaying,
  onExpand,
}: {
  /** The bottom-right corner's frame; `offset` moves it to the others. */
  frame: { x: number; y: number; w: number; h: number };
  offset: { x: Animated.Value; y: Animated.Value };
  /** Dragging it to another corner. */
  panHandlers: GestureResponderHandlers;
  radius: number;
  nowPlaying: NowPlaying;
  onExpand: () => void;
}) {
  const player = getPlayer();
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: player.bufferedPosition,
  });
  const { video, idleStopped } = nowPlaying;
  const duration = player.duration || video.durationSeconds || 0;
  const fraction =
    !video.isLive && duration > 0 ? Math.min(1, currentTime / duration) : 0;
  // "Still watching?" (a live stream unloaded for idleness): play reloads it.
  const togglePlaying = () => {
    noteInteraction();
    if (idleStopped) resumeAfterIdle();
    else if (isPlaying) player.pause();
    else player.play();
  };

  return (
    <Animated.View
      {...panHandlers}
      style={[
        styles.box,
        {
          left: frame.x,
          top: frame.y,
          width: frame.w,
          height: frame.h,
          borderRadius: radius,
          transform: [{ translateX: offset.x }, { translateY: offset.y }],
        },
      ]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={`Open player: ${video.title}`}
        onPress={onExpand}
      />
      <View style={styles.dim} pointerEvents="none" />
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={isPlaying && !idleStopped ? "Pause" : "Play"}
        onPress={togglePlaying}
        style={[styles.button, styles.play]}
      >
        <SymbolView
          name={isPlaying && !idleStopped ? "pause.fill" : "play.fill"}
          tintColor="#fff"
          size={22}
        />
      </Pressable>
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Close player"
        onPress={stopPlayback}
        style={[styles.button, styles.close]}
      >
        <SymbolView name="xmark" tintColor="#fff" size={20} />
      </Pressable>
      {fraction > 0 ? (
        <View style={styles.track} pointerEvents="none">
          <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    overflow: "hidden",
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.18)" },
  button: {
    position: "absolute",
    top: 6,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  play: { left: 6 },
  close: { right: 6 },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  fill: { height: 3, backgroundColor: BRAND },
});
