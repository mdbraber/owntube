import type {
  NativeMusicCommand,
  NativeMusicState,
  NativeTrack,
} from "@web/components/music-app/native-audio";
import {
  MUSIC_APP_UA_TOKEN,
  NATIVE_MUSIC_EVENT,
} from "@web/components/music-app/native-audio";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import { createVideoPlayer, type VideoPlayer } from "expo-video";
import {
  type ComponentType,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import WebView from "react-native-webview";
import type {
  IOSWebViewProps,
  ShouldStartLoadRequest,
  WebViewMessageEvent,
} from "react-native-webview/lib/WebViewTypes";
import { ServerSetup } from "@/components/server-setup";
import { isChangeServer } from "@/lib/app-bridge";
import { SERVER_ORIGIN, SERVER_URL, webUrl } from "@/lib/config";
import { useWebViewBack } from "@/lib/web-back";

/** iOS props only (see components/web-screen.tsx). */
const IOSWebView = WebView as unknown as ComponentType<
  IOSWebViewProps & { ref?: Ref<WebView> }
>;

const USER_AGENT = `${MUSIC_APP_UA_TOKEN}${Constants.expoConfig?.version ?? "0"}`;
const BLACK = "#030303";
const REPORT_MS = 500;

/** Pages the Music app shows: its own, and signing in. */
function allowedPath(pathname: string): boolean {
  return (
    pathname === "/music" ||
    pathname.startsWith("/music/") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/api/auth/")
  );
}

/** A song's audio URL from the server (`music.stream` is public: no session needed). */
async function streamUrl(videoId: string): Promise<string> {
  const input = encodeURIComponent(JSON.stringify({ json: { videoId } }));
  const res = await fetch(`${SERVER_URL}/api/trpc/music.stream?input=${input}`);
  const body = (await res.json()) as {
    result?: { data?: { json?: { audio?: string | null } } };
  };
  const audio = body.result?.data?.json?.audio;
  if (!audio) throw new Error("no audio");
  return new URL(audio, SERVER_URL).href;
}

/**
 * OwnTube Music for iPhone and iPad: the web app's Music pages full screen,
 * with the songs played here, natively, so they keep playing with the screen
 * locked and show on the lock screen. The page drives this player through
 * the bridge (apps/web components/music-app/native-audio.ts) and hands it
 * the queue, so it can go on to the next song by itself in the background.
 */
export function MusicRoot() {
  const web = useRef<WebView | null>(null);
  const [loading, setLoading] = useState(true);
  /** "Change server", asked for from the Library page. */
  const [changing, setChanging] = useState(false);
  const onNavigationStateChange = useWebViewBack(web);
  const playerRef = useRef<VideoPlayer | null>(null);
  const queue = useRef<{
    tracks: NativeTrack[];
    index: number;
    repeat: "off" | "all" | "one";
  }>({ tracks: [], index: 0, repeat: "off" });
  const advanced = useRef<number | undefined>(undefined);

  if (!playerRef.current) {
    const p = createVideoPlayer(null);
    p.loop = false;
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
    p.audioMixingMode = "doNotMix";
    playerRef.current = p;
  }
  const player = playerRef.current;

  const load = useCallback(
    (url: string, track: NativeTrack, play: boolean) => {
      player.replace({
        uri: url,
        metadata: {
          title: track.title,
          artist: track.artist,
          ...(track.artwork ? { artwork: track.artwork } : {}),
        },
      });
      if (play) player.play();
    },
    [player],
  );

  // Tell the page how playback is going (it renders the controls).
  const report = useCallback(
    (extra: Partial<NativeMusicState> = {}) => {
      const state: NativeMusicState = {
        playing: player.playing,
        buffering: player.status === "loading",
        position: player.currentTime,
        duration: player.duration || 0,
        ...(advanced.current !== undefined
          ? { advanced: advanced.current }
          : {}),
        ...extra,
      };
      advanced.current = undefined;
      web.current?.injectJavaScript(
        `window.dispatchEvent(new CustomEvent(${JSON.stringify(NATIVE_MUSIC_EVENT)},{detail:${JSON.stringify(state)}}));true;`,
      );
    },
    [player],
  );

  useEffect(() => {
    const id = setInterval(() => report(), REPORT_MS);
    const subs = [
      player.addListener("statusChange", ({ status }) => {
        if (status === "error") report({ error: true });
      }),
      // At the end of a song, go on to the next one here: the page may be
      // asleep (screen locked), so it only hears about it afterwards.
      player.addListener("playToEnd", () => {
        const q = queue.current;
        if (q.repeat === "one") {
          player.currentTime = 0;
          player.play();
          return;
        }
        let next = q.index + 1;
        if (next >= q.tracks.length) {
          if (q.repeat !== "all" || q.tracks.length === 0) return;
          next = 0;
        }
        const track = q.tracks[next];
        if (!track) return;
        q.index = next;
        advanced.current = next;
        void streamUrl(track.id)
          .then((url) => load(url, track, true))
          .catch(() => report({ error: true }));
      }),
    ];
    return () => {
      clearInterval(id);
      for (const s of subs) s.remove();
    };
  }, [player, report, load]);

  useEffect(() => () => player.release(), [player]);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let msg: NativeMusicCommand;
      try {
        msg = JSON.parse(event.nativeEvent.data) as NativeMusicCommand;
      } catch {
        return;
      }
      if (isChangeServer(event.nativeEvent.data)) {
        player.pause();
        setChanging(true);
        return;
      }
      if (msg?.type !== "music") return;
      switch (msg.cmd) {
        case "load":
          queue.current.index = msg.index;
          load(msg.url, msg.track, msg.play);
          break;
        case "play":
          player.play();
          break;
        case "pause":
          player.pause();
          break;
        case "seek":
          player.currentTime = msg.seconds;
          break;
        case "queue":
          queue.current = {
            tracks: msg.queue,
            index: msg.index,
            repeat: msg.repeat,
          };
          break;
      }
      report();
    },
    [player, load, report],
  );

  const onShouldStartLoadWithRequest = useCallback(
    (request: ShouldStartLoadRequest) => {
      let url: URL;
      try {
        url = new URL(request.url);
      } catch {
        return false;
      }
      if (url.origin !== SERVER_ORIGIN) return false;
      if (allowedPath(url.pathname)) return true;
      // The rest of OwnTube isn't part of this app: back to Music.
      web.current?.injectJavaScript('window.location.replace("/music");true;');
      return false;
    },
    [],
  );

  if (changing) return <ServerSetup onCancel={() => setChanging(false)} />;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <IOSWebView
        ref={web}
        source={{ uri: webUrl("/music") }}
        style={styles.root}
        applicationNameForUserAgent={USER_AGENT}
        contentInsetAdjustmentBehavior="never"
        allowsInlineMediaPlayback
        allowsAirPlayForMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsBackForwardNavigationGestures
        allowsLinkPreview={false}
        bounces={false}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onLoadEnd={() => setLoading(false)}
        onNavigationStateChange={onNavigationStateChange}
        onContentProcessDidTerminate={() => web.current?.reload()}
      />
      {loading ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#ff0033" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BLACK },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BLACK,
  },
});
