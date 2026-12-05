import type { VideoPlayer } from "expo-video";
import { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import {
  CastButton,
  MediaStreamType,
  useRemoteMediaClient,
} from "react-native-google-cast";
import { castSource, type NowPlaying } from "@/player/store";

/**
 * Google Cast: the system's Cast button (Chromecast, and TVs with Cast built
 * in, like an Android TV box), as the web player in Chrome offers. Picking a
 * device starts a session; `useCastCurrentVideo` then plays the video there.
 */
export function GoogleCastButton() {
  return <CastButton style={styles.button} />;
}

/**
 * While a Cast session is on: loads the current video on the receiver (from
 * where it is here, its title and artwork shown there), and pauses it here.
 * Again for each new video played while the session lasts.
 */
export function useCastCurrentVideo(
  player: VideoPlayer,
  nowPlaying: NowPlaying,
  onMessage: (message: string) => void,
) {
  const client = useRemoteMediaClient();
  const { video } = nowPlaying;
  // What was sent on this session, so a re-render doesn't send it again.
  const sent = useRef<{ client: unknown; videoId: string } | null>(null);

  useEffect(() => {
    if (!client) {
      sent.current = null;
      return;
    }
    if (
      sent.current?.client === client &&
      sent.current.videoId === video.videoId
    ) {
      return;
    }
    const source = castSource();
    if (!source) return; // The detail hasn't come yet; this runs again.
    sent.current = { client, videoId: video.videoId };
    const at = player.currentTime;
    void client
      .loadMedia({
        autoplay: true,
        startTime:
          !source.live && Number.isFinite(at) && at > 1 ? at : undefined,
        mediaInfo: {
          contentUrl: source.url,
          contentType: source.contentType,
          streamType: source.live
            ? MediaStreamType.LIVE
            : MediaStreamType.BUFFERED,
          streamDuration: source.durationSeconds,
          metadata: {
            type: "movie",
            title: video.title,
            subtitle: video.channelName,
            images: video.poster ? [{ url: video.poster }] : [],
          },
        },
      })
      .then(() => {
        player.pause();
        onMessage("Casting");
      })
      .catch(() => {
        sent.current = null;
        onMessage("Couldn't cast this video");
      });
  }, [client, video, player, onMessage]);
}

const styles = StyleSheet.create({
  // The web's h-9 w-9 button; tintColor styles the native button's icon.
  button: { width: 36, height: 36, tintColor: "white" },
});
