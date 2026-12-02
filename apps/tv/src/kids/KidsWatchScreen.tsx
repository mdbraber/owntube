import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { UnifiedVideo } from "@web/server/catalog/types";
import { useEvent } from "expo";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  useTVEventHandler,
  useWindowDimensions,
  View,
} from "react-native";
import { KidsPinPad } from "@/kids/KidsPinPad";
import {
  KidsMessage,
  KidsPill,
  KidsVideoTile,
  kidsColors,
} from "@/kids/kids-ui";
import { useKidsAudience } from "@/kids/use-kids-audience";
import { getToken } from "@/lib/auth-token";
import { formatTime, viaInstance } from "@/lib/format";
import { manifestUrl } from "@/lib/playback-url";
import { trpcClient } from "@/lib/trpc";
import { trpc } from "@/lib/trpc-react";
import { createStyles, s } from "@/lib/ui-scale";

const HIDE_CONTROLS_MS = 4000;
const NEXT_COUNTDOWN = 8;
const SEEK_SECONDS = 10;

/**
 * OwnTube Kids' player: the video full screen, a simple bar (play/pause,
 * progress) that comes up with any key, and at the end YouTube Kids' own
 * suggestions, the first of which plays by itself after a few seconds.
 * Left/right skip 10 seconds; Back leaves.
 */
export function KidsWatchScreen({
  videoId,
  onPlay,
  onBack,
}: {
  videoId: string;
  onPlay: (video: UnifiedVideo) => void;
  onBack: () => void;
}) {
  const detail = trpc.kids.video.useQuery({ videoId }, { retry: 1 });
  const audience = useKidsAudience();
  const related = trpc.kids.related.useQuery(
    { videoId, audience },
    { staleTime: 10 * 60_000 },
  );
  const next = related.data?.videos ?? [];
  const [auth, setAuth] = useState<Record<string, string> | null>(null);
  const [controls, setControls] = useState(true);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [blocking, setBlocking] = useState(false);
  /** Down shows the parents' button (OK then presses it, not play/pause). */
  const [parentRow, setParentRow] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const player = useVideoPlayer(null, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 1;
  });
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  // The position, polled: the bar only needs it twice a second.
  const [position, setPosition] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPosition(player.currentTime), 500);
    return () => clearInterval(t);
  }, [player]);
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });

  useEffect(() => {
    getToken().then((token) =>
      setAuth(token ? { Authorization: `Bearer ${token}` } : {}),
    );
  }, []);

  // A new video: load it from the start.
  useEffect(() => {
    const d = detail.data;
    if (!d || auth === null) return;
    const uri = manifestUrl(d);
    if (!uri) return;
    setEnded(false);
    setCountdown(null);
    player.replace({
      uri,
      headers: auth,
      metadata: {
        title: d.title,
        artist: d.channelName,
        artwork: d.thumbnailUrl ? viaInstance(d.thumbnailUrl) : undefined,
      },
    });
    player.play();
  }, [detail.data, auth, player]);

  useEffect(() => {
    void activateKeepAwakeAsync("kids-player");
    return () => {
      void deactivateKeepAwake("kids-player");
    };
  }, []);

  useEffect(() => {
    const sub = player.addListener("playToEnd", () => {
      setEnded(true);
      setControls(true);
      setCountdown(NEXT_COUNTDOWN);
    });
    return () => sub.remove();
  }, [player]);

  // Count down to the next video once this one has ended.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const first = next[0];
      if (first) onPlay(first);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c ?? 1) - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, next, onPlay]);

  const reveal = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (player.playing) setControls(false);
    }, HIDE_CONTROLS_MS);
  }, [player]);

  useEffect(() => {
    if (isPlaying) reveal();
  }, [isPlaying, reveal]);

  const togglePlay = useCallback(() => {
    if (player.playing) player.pause();
    else player.play();
    reveal();
  }, [player, reveal]);

  useTVEventHandler((event) => {
    if (ended || blocking) return;
    if (parentRow) {
      if (event.eventType === "up") setParentRow(false);
      return;
    }
    switch (event.eventType) {
      // OK is the surface's own press (below): a handler here would run too.
      case "playPause":
        togglePlay();
        break;
      case "left":
        player.seekBy(-SEEK_SECONDS);
        reveal();
        break;
      case "right":
        player.seekBy(SEEK_SECONDS);
        reveal();
        break;
      case "down":
        if (detail.data?.channelId) setParentRow(true);
        setControls(true);
        break;
      case "up":
        reveal();
        break;
    }
  });

  // Back closes the keypad or the parents' row before it leaves the video.
  const overlayRef = useRef({ blocking, parentRow });
  overlayRef.current = { blocking, parentRow };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (overlayRef.current.blocking) {
        setBlocking(false);
        return true;
      }
      if (overlayRef.current.parentRow) {
        setParentRow(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const block = useCallback(
    async (pin: string) => {
      const d = detail.data;
      if (!d?.channelId) return "No channel to block.";
      try {
        await trpcClient.kids.blockChannel.mutate({
          channelId: d.channelId,
          name: d.channelName ?? "",
          pin,
        });
      } catch (e) {
        return e instanceof Error ? e.message : "Wrong PIN.";
      }
      setBlocking(false);
      onBack();
      return null;
    },
    [detail.data, onBack],
  );

  if (detail.isError) {
    return (
      <View style={styles.message}>
        <KidsMessage
          title="Not in Kids"
          detail="This video can't play here. Press Back."
        />
      </View>
    );
  }

  const d = detail.data;
  const duration = d?.durationSeconds ?? player.duration;
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;
  const loading = !d || status === "loading" || status === "idle";

  return (
    <View style={styles.root}>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        contentFit="contain"
        nativeControls={false}
      />
      {/* The focus target while watching: tvOS sends the remote's keys only
          to an app with something focused, and OK is this surface's press. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        focusable={!ended && !blocking && !parentRow}
        hasTVPreferredFocus={!ended && !blocking && !parentRow}
        onPress={togglePlay}
        accessibilityLabel={isPlaying ? "Pause" : "Play"}
      />
      {loading && !ended ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={kidsColors.yellow} />
        </View>
      ) : null}
      {ended ? (
        <EndCard
          videos={next.slice(0, 4)}
          countdown={countdown}
          onPlay={onPlay}
          onReplay={() => {
            setEnded(false);
            setCountdown(null);
            player.currentTime = 0;
            player.play();
          }}
          onStop={() => setCountdown(null)}
        />
      ) : (controls || parentRow) && d ? (
        <View style={styles.bar}>
          <View style={styles.barRow}>
            <MaterialCommunityIcons
              name={isPlaying ? "pause-circle" : "play-circle"}
              size={s(64)}
              color={kidsColors.white}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {d.title}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${progress * 100}%` }]} />
              </View>
            </View>
            <Text style={styles.time}>
              {formatTime(position)} / {formatTime(duration)}
            </Text>
          </View>
          {parentRow ? (
            <View style={styles.barActions}>
              <KidsPill
                hasTVPreferredFocus
                label="Parents: block this channel"
                onPress={() => {
                  setParentRow(false);
                  setBlocking(true);
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {blocking ? (
        <KidsPinPad
          title="Block this channel?"
          subtitle={`Parents: enter your PIN to hide ${d?.channelName ?? "this channel"} from OwnTube Kids.`}
          onSubmit={block}
          onClose={() => setBlocking(false)}
        />
      ) : null}
    </View>
  );
}

function EndCard({
  videos,
  countdown,
  onPlay,
  onReplay,
  onStop,
}: {
  videos: UnifiedVideo[];
  countdown: number | null;
  onPlay: (video: UnifiedVideo) => void;
  onReplay: () => void;
  onStop: () => void;
}) {
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - s(48) * 2 - s(28) * 3) / 4);
  return (
    <View style={styles.end}>
      <Text style={styles.endTitle}>
        {countdown !== null && videos[0]
          ? `Next in ${countdown}…`
          : "Watch next"}
      </Text>
      <View style={styles.endRow}>
        {videos.map((v, i) => (
          <KidsVideoTile
            key={v.videoId}
            video={v}
            width={tile}
            onPress={onPlay}
            hasTVPreferredFocus={i === 0}
          />
        ))}
      </View>
      <View style={styles.endActions}>
        <KidsPill label="Watch again" onPress={onReplay} />
        {countdown !== null ? <KidsPill label="Wait" onPress={onStop} /> : null}
      </View>
    </View>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: "black" },
  center: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  message: {
    flex: 1,
    backgroundColor: kidsColors.cream,
    justifyContent: "center",
  },
  bar: {
    position: "absolute",
    left: 40,
    right: 40,
    bottom: 36,
    backgroundColor: "rgba(15,23,42,0.78)",
    borderRadius: 36,
    paddingHorizontal: 28,
    paddingVertical: 18,
    gap: 14,
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: 20 },
  barActions: { flexDirection: "row", justifyContent: "flex-end" },
  title: {
    color: kidsColors.white,
    fontSize: 24,
    fontWeight: "900",
    marginBottom: 10,
  },
  track: {
    height: 14,
    borderRadius: 7,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
  },
  fill: { height: "100%", backgroundColor: kidsColors.yellow },
  time: { color: kidsColors.white, fontSize: 20, fontWeight: "800" },
  end: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,246,224,0.96)",
    justifyContent: "center",
    gap: 28,
  },
  endTitle: {
    color: kidsColors.ink,
    fontSize: 40,
    fontWeight: "900",
    paddingHorizontal: 48,
  },
  endRow: { flexDirection: "row", gap: 28, paddingHorizontal: 48 },
  endActions: {
    flexDirection: "row",
    gap: 20,
    paddingHorizontal: 48,
  },
});
