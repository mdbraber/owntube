import { useEvent } from "expo";
import type { VideoPlayer } from "expo-video";
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sym } from "@/components/sym";

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** A caption track's identity in the menu (its id is optional). */
export function trackKey(track: {
  id?: string;
  language?: string;
  label?: string;
}) {
  return track.id ?? `${track.language ?? ""}:${track.label ?? ""}`;
}

/**
 * Speed and captions on Android: the gear opens a bottom sheet, as YouTube's
 * Android app does (iPhone: settings-menu.tsx, a SwiftUI menu).
 */
export function SettingsMenu({
  player,
  live,
}: {
  player: VideoPlayer;
  live: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<"main" | "speed" | "captions" | null>(null);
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
  const close = () => setOpen(null);

  const rows =
    open === "speed"
      ? SPEEDS.map((speed) => ({
          key: String(speed),
          label: speed === 1 ? "Normal" : `${speed}×`,
          checked: playbackRate === speed,
          onPress: () => {
            const wasPlaying = player.playing;
            player.playbackRate = speed;
            if (!wasPlaying) player.pause();
            close();
          },
        }))
      : open === "captions"
        ? [
            {
              key: "off",
              label: "Off",
              checked: !subtitleTrack,
              onPress: () => {
                player.subtitleTrack = null;
                close();
              },
            },
            ...availableSubtitleTracks.map((track) => ({
              key: trackKey(track),
              label: track.label || track.language || track.id || "Captions",
              checked: subtitleTrack
                ? trackKey(subtitleTrack) === trackKey(track)
                : false,
              onPress: () => {
                player.subtitleTrack = track;
                close();
              },
            })),
          ]
        : [
            ...(!live
              ? [
                  {
                    key: "speed",
                    label: `Playback speed · ${playbackRate === 1 ? "Normal" : `${playbackRate}×`}`,
                    checked: false,
                    onPress: () => setOpen("speed"),
                  },
                ]
              : []),
            ...(availableSubtitleTracks.length > 0
              ? [
                  {
                    key: "captions",
                    label: `Captions · ${subtitleTrack ? subtitleTrack.label || subtitleTrack.language : "Off"}`,
                    checked: false,
                    onPress: () => setOpen("captions"),
                  },
                ]
              : []),
          ];

  return (
    <View style={styles.icon}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        hitSlop={10}
        onPress={() => setOpen("main")}
      >
        <Sym name="gearshape.fill" tintColor="#fff" size={22} />
      </Pressable>
      <Modal
        visible={open !== null}
        transparent
        animationType="slide"
        onRequestClose={close}
      >
        <Pressable style={styles.scrim} onPress={close} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <ScrollView>
            {rows.map((row) => (
              <Pressable
                key={row.key}
                onPress={row.onPress}
                android_ripple={{ color: "rgba(255,255,255,0.1)" }}
                style={styles.row}
              >
                <Text style={styles.rowText}>{row.label}</Text>
                {row.checked ? <Text style={styles.check}>✓</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    backgroundColor: "#212121",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 8,
    maxHeight: "60%",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    minHeight: 52,
  },
  rowText: { flex: 1, color: "#fff", fontSize: 16 },
  check: { color: "#fff", fontSize: 18 },
});
