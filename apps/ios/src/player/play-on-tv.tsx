import { Button, Host, Image, Label, Menu } from "@expo/ui/swift-ui";
import type { VideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getToken } from "@/lib/session";
import { trpc } from "@/lib/trpc";

type OwnTubeTv = { deviceId: string; name: string };

/** How often the list of TVs that are on is asked again (as the web's). */
const REFRESH_MS = 15_000;

/**
 * The account's OwnTube TV apps that are on right now (each polls
 * `tvRemote.poll` while open). Signed out there are none.
 */
export function useOwnTubeTvs(): OwnTubeTv[] {
  const [tvs, setTvs] = useState<OwnTubeTv[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!(await getToken())) return;
      const list = await trpc.tvRemote.devices.query().catch(() => null);
      if (!cancelled && list) setTvs(list);
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  return tvs;
}

/**
 * Play on TV, as the web player's TV button: the viewer's OwnTube TV apps
 * (an Android or Apple TV with OwnTube, which AirPlay may not reach). The TV
 * plays the video with its own player from where it is here, and it pauses
 * here. A menu, so a stray tap doesn't start the video on a TV.
 */
export function PlayOnTvMenu({
  tvs,
  player,
  videoId,
  size = 36,
  onSent,
}: {
  tvs: OwnTubeTv[];
  player: VideoPlayer;
  videoId: string;
  /** The trigger's touch box. */
  size?: number;
  /** What happened, for a short message (sent, or why not). */
  onSent: (message: string) => void;
}) {
  const playOn = (tv: OwnTubeTv) => {
    const at = player.currentTime;
    void trpc.tvRemote.sendToDevice
      .mutate({
        deviceId: tv.deviceId,
        videoId,
        startSeconds:
          Number.isFinite(at) && at > 5 ? Math.floor(at) : undefined,
      })
      .then(({ ok }) => {
        if (!ok) return onSent(`${tv.name} is no longer on`);
        player.pause();
        onSent(`Playing on ${tv.name}`);
      })
      .catch(() => onSent("Couldn't reach the TV"));
  };
  return (
    <View style={[styles.icon, { width: size, height: size }]}>
      <Host matchContents>
        <Menu label={<Image systemName="tv" color="white" size={18} />}>
          {tvs.map((tv) => (
            <Button key={tv.deviceId} onPress={() => playOn(tv)}>
              <Label title={`Play on ${tv.name}`} systemImage="tv" />
            </Button>
          ))}
        </Menu>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: "center", justifyContent: "center" },
});
