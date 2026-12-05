import { Host, Image, Menu, Picker, Text } from "@expo/ui/swift-ui";
import { pickerStyle, rotationEffect, tag } from "@expo/ui/swift-ui/modifiers";
import { useEvent } from "expo";
import type { VideoPlayer } from "expo-video";
import { StyleSheet, View } from "react-native";

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** A caption track's identity in the menu (its id is optional). */
export function trackKey(track: {
  id?: string;
  language?: string;
  label?: string;
}) {
  return track.id ?? `${track.language ?? ""}:${track.label ?? ""}`;
}

/** Speed and captions, in a native menu (what Apple's controls had). */
export function SettingsMenu({
  player,
  live,
  trigger = "gear",
  size = 44,
}: {
  player: VideoPlayer;
  live: boolean;
  /** gear (the immersive controls), or the web player's ⋮ (More controls). */
  trigger?: "gear" | "more";
  /** The trigger's touch box. */
  size?: number;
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
    <View style={[styles.icon, { width: size, height: size }]}>
      <Host matchContents>
        <Menu
          label={
            trigger === "more" ? (
              // SF Symbols' ellipsis turned upright: the web's ⋮.
              <Image
                systemName="ellipsis"
                color="white"
                size={18}
                modifiers={[rotationEffect(90)]}
              />
            ) : (
              <Image systemName="gearshape.fill" color="white" size={20} />
            )
          }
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

const styles = StyleSheet.create({
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
