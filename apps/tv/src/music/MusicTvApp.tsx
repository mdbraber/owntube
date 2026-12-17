import { Feather } from "@expo/vector-icons";
import type { WebMusicItem } from "@web/server/music/catalog";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  Text,
  TVEventControl,
  useTVEventHandler,
  View,
} from "react-native";
import { LOGO_WORDMARK } from "@/assets";
import { FocusButton } from "@/components/FocusButton";
import { IconButton } from "@/components/IconButton";
import { MusicRow } from "@/components/MusicRow";
import { MusicTrackRow } from "@/components/MusicTrackRow";
import { UpdateNotice } from "@/components/UpdateNotice";
import { getToken } from "@/lib/auth-token";
import { baseUrl } from "@/lib/config";
import { formatTime, viaInstance } from "@/lib/format";
import type { Nav } from "@/lib/navigation";
import { ScreenActiveProvider } from "@/lib/screen-active";
import { trpcClient } from "@/lib/trpc";
import { trpc } from "@/lib/trpc-react";
import { type TVFocusGuide, TVFocusGuideView } from "@/lib/tv-focus";
import { createStyles, s } from "@/lib/ui-scale";
import {
  type TvMusicPlayer,
  TvMusicProvider,
  usePosition,
  useTvMusic,
} from "@/music/music-player";
import { MusicScreen } from "@/screens/MusicScreen";
import { WatchScreen } from "@/screens/WatchScreen";
import { colors, fontSize, spacing } from "@/theme";

type Section = "home" | "library";

/**
 * OwnTube Music on the TV (`APP_VARIANT=music`): YouTube Music's screens
 * (MusicScreen) and a Library, a rail to move between them, the song playing
 * along the bottom, and Now playing over everything. Songs play as audio in
 * one player for the whole app; Now playing → Video opens the song's video.
 */
export function MusicTvApp(props: {
  onSignOut: () => void;
  onSwitchProfile: () => void;
  onChangeServer: () => void;
}) {
  return (
    <TvMusicProvider>
      <Frame {...props} />
    </TvMusicProvider>
  );
}

function Frame({
  onSignOut,
  onSwitchProfile,
  onChangeServer,
}: {
  onSignOut: () => void;
  onSwitchProfile: () => void;
  onChangeServer: () => void;
}) {
  const music = useTvMusic();
  const [section, setSection] = useState<Section>("home");
  const [nowPlaying, setNowPlaying] = useState(false);
  const [video, setVideo] = useState<{ id: string; at: number } | null>(null);
  /** Now playing's Video: the song's video over it, following the audio. */
  const [videoMode, setVideoMode] = useState(false);
  /** Pages open in each section (an album over Home, a saved one in Library). */
  const [homeDepth, setHomeDepth] = useState(0);
  const [libraryDepth, setLibraryDepth] = useState(0);
  const depth = section === "home" ? homeDepth : libraryDepth;

  const nav = useMemo<Nav>(
    () => ({
      openVideo: (videoId) => setVideo({ id: videoId, at: 0 }),
      openChannel: () => {},
      openShorts: () => {},
      openSearch: () => setSection("home"),
      playMusic: (tracks, start, label) => {
        music.playTracks(tracks, start, label);
        setNowPlaying(true);
      },
    }),
    [music.playTracks],
  );

  // Back closes the video, then Now playing; the sections handle their own.
  const layers = useRef({ nowPlaying, video, videoMode, section, depth });
  layers.current = { nowPlaying, video, videoMode, section, depth };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      // The video player hides its controls first, then hands Back here.
      if (layers.current.video) {
        setVideo(null);
        music.player.play();
        return true;
      }
      if (layers.current.videoMode) {
        setVideoMode(false);
        return true;
      }
      if (layers.current.nowPlaying) {
        setNowPlaying(false);
        return true;
      }
      // Library (with nothing open in it) goes back to Home.
      if (layers.current.section === "library" && layers.current.depth === 0) {
        setSection("home");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [music.player]);
  // tvOS: the Menu key leaves the app unless there is somewhere to go back to.
  const canGoBack =
    nowPlaying || video !== null || depth > 0 || section !== "home";
  useEffect(() => {
    if (canGoBack) TVEventControl.enableTVMenuKey();
    else TVEventControl.disableTVMenuKey();
  }, [canGoBack]);

  const covered = nowPlaying || video !== null;
  return (
    <View style={styles.root}>
      <View style={[styles.main, covered && styles.hidden]}>
        <View style={styles.rail}>
          <Image
            source={LOGO_WORDMARK}
            style={styles.logo}
            resizeMode="contain"
          />
          <FocusButton
            label="Home"
            icon="home"
            variant={section === "home" ? "primary" : "ghost"}
            onPress={() => setSection("home")}
          />
          <FocusButton
            label="Library"
            icon="bookmark"
            variant={section === "library" ? "primary" : "ghost"}
            onPress={() => setSection("library")}
          />
          {music.current ? (
            <FocusButton
              label="Now playing"
              icon="music"
              variant="ghost"
              onPress={() => setNowPlaying(true)}
            />
          ) : null}
          <View style={{ flex: 1 }} />
          <UpdateNotice />
          <FocusButton
            label="Switch profile"
            variant="ghost"
            onPress={onSwitchProfile}
          />
          <FocusButton label="Sign out" variant="ghost" onPress={onSignOut} />
          <FocusButton
            label="Change server"
            variant="ghost"
            onPress={() => {
              music.pause();
              onChangeServer();
            }}
          />
        </View>
        <View style={styles.content}>
          <View style={[styles.flex, section !== "home" && styles.hidden]}>
            <ScreenActiveProvider active={!covered && section === "home"}>
              <MusicScreen nav={nav} onDepth={setHomeDepth} />
            </ScreenActiveProvider>
          </View>
          {section === "library" ? (
            <ScreenActiveProvider active={!covered}>
              <LibraryScreen nav={nav} onDepth={setLibraryDepth} />
            </ScreenActiveProvider>
          ) : null}
          {music.current ? (
            <NowPlayingStrip music={music} onOpen={() => setNowPlaying(true)} />
          ) : null}
        </View>
      </View>
      {/* Not under the video: its buttons would still take focus there. */}
      {nowPlaying && !video && !videoMode ? (
        <NowPlayingScreen music={music} onVideo={() => setVideoMode(true)} />
      ) : null}
      {nowPlaying && videoMode && !video ? (
        <View style={styles.overlay}>
          <MusicVideo music={music} onSong={() => setVideoMode(false)} />
        </View>
      ) : null}
      {video ? (
        <View style={styles.overlay}>
          <WatchScreen
            key={video.id}
            videoId={video.id}
            resumeSeconds={video.at}
            onReplaceVideo={(id) => setVideo({ id, at: 0 })}
            onOpenChannel={() => {}}
            onBack={() => {
              setVideo(null);
              music.player.play();
            }}
            onHome={() => {
              setVideo(null);
              setNowPlaying(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Drift (seconds) the video is moved back onto the audio for. */
const VIDEO_JUMP_SEC = 0.5;
/** Drift (seconds) under which the video plays at normal speed. */
const VIDEO_IN_STEP_SEC = 0.08;
/** The controls hide after this long without a key. */
const VIDEO_CONTROLS_MS = 4000;

/**
 * Now playing's Video, full screen: the song's video as a picture following
 * the music player, which plays on (and keeps the sound, the queue and the
 * system's media controls), so switching Song <-> Video never interrupts the
 * music. The video plays muted, kept in step with the audio: small drift is
 * evened out by its speed, a large one (a seek, a new track) moves it. The
 * cover shows until the first frame does. Any key brings the controls back.
 */
function MusicVideo({
  music,
  onSong,
}: {
  music: TvMusicPlayer;
  onSong: () => void;
}) {
  const track = music.current;
  const video = useVideoPlayer(null, (p) => {
    p.muted = true;
    p.loop = false;
    // Never take the sound (or audio focus) from the music player.
    p.audioMixingMode = "mixWithOthers";
    p.showNowPlayingNotification = false;
  });
  const { status } = useEvent(video, "statusChange", {
    status: video.status,
  });
  const [shown, setShown] = useState(false);
  const { position, duration } = usePosition(music.player, track?.durationSec);

  // Load the current track's video, starting where the audio is.
  const trackId = track?.id;
  useEffect(() => {
    if (!trackId) return;
    let cancelled = false;
    setShown(false);
    void Promise.all([
      trpcClient.music.stream.query({ videoId: trackId }),
      getToken(),
    ])
      .then(([stream, auth]) => {
        if (cancelled || !stream.hls) return;
        // H.264 only: the master's AV1 and VP9 rungs don't decode everywhere.
        video.replace({
          uri: `${baseUrl()}${stream.hls}&family=avc`,
          headers: auth ? { Authorization: `Bearer ${auth}` } : {},
        });
        video.currentTime = music.player.currentTime;
        video.play();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trackId, video, music.player]);

  // Keep it in step with the audio.
  useEffect(() => {
    const id = setInterval(() => {
      if (video.status !== "readyToPlay") return;
      const audio = music.player;
      if (!audio.playing) {
        if (video.playing) video.pause();
        if (Math.abs(video.currentTime - audio.currentTime) > VIDEO_JUMP_SEC)
          video.currentTime = audio.currentTime;
        return;
      }
      const drift = video.currentTime - audio.currentTime;
      if (Math.abs(drift) > VIDEO_JUMP_SEC) {
        // A little ahead: the seek itself takes a moment.
        video.currentTime = audio.currentTime + 0.2;
        video.playbackRate = 1;
      } else if (Math.abs(drift) > VIDEO_IN_STEP_SEC) {
        video.playbackRate = drift > 0 ? 0.95 : 1.05;
      } else {
        video.playbackRate = 1;
      }
      if (!video.playing) video.play();
      if (video.currentTime > 0.1) setShown(true);
    }, 250);
    return () => clearInterval(id);
  }, [video, music.player]);

  // Controls: up on any key, gone after a few seconds without one.
  // Hidden, focus goes back to play/pause, so OK on the bare video pauses or
  // plays rather than acting on whichever button had it last.
  const [controls, setControls] = useState(true);
  const playGuide = useRef<TVFocusGuide>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reveal = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      setControls(false);
      playGuide.current?.requestTVFocus?.();
    }, VIDEO_CONTROLS_MS);
  }, []);
  useEffect(() => {
    reveal();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [reveal]);
  useTVEventHandler((event) => {
    if (event.eventType !== "focus" && event.eventType !== "blur") reveal();
  });

  if (!track) return null;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <View style={styles.videoRoot}>
      <VideoView
        player={video}
        style={styles.videoView}
        contentFit="contain"
        nativeControls={false}
      />
      {!shown ? (
        <View style={styles.videoCover}>
          <Artwork track={track} size={360} />
          {status === "error" ? (
            <Text style={styles.nowArtist}>No video for this song.</Text>
          ) : null}
        </View>
      ) : null}
      {/* Never flattened: switching opacity would otherwise re-parent the
          focused button and leave the remote with nothing to act on. */}
      <View
        collapsable={false}
        style={[styles.videoControls, !controls && styles.faded]}
        pointerEvents="box-none"
      >
        <Text style={[styles.nowTitle, styles.videoTitle]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.nowArtist} numberOfLines={1}>
          {track.artists.map((a) => a.name).join(", ")}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        <View style={styles.times}>
          <Text style={styles.time}>{formatTime(position)}</Text>
          <Text style={styles.time}>{formatTime(duration)}</Text>
        </View>
        <View style={styles.controls}>
          <IconButton icon="skip-back" onPress={music.previous} large />
          <TVFocusGuideView ref={playGuide} autoFocus>
            <IconButton
              icon={music.playing ? "pause" : "play"}
              onPress={music.toggle}
              large
              hasTVPreferredFocus
            />
          </TVFocusGuideView>
          <IconButton icon="skip-forward" onPress={music.next} large />
          <FocusButton label="Song" icon="music" onPress={onSong} />
        </View>
      </View>
    </View>
  );
}

function Artwork({ track, size }: { track: WebMusicItem; size: number }) {
  return track.thumbnailUrl ? (
    <Image
      source={{ uri: viaInstance(track.thumbnailUrl) }}
      style={{ width: s(size), height: s(size), borderRadius: s(8) }}
    />
  ) : (
    <View
      style={{
        width: s(size),
        height: s(size),
        borderRadius: s(8),
        backgroundColor: colors.muted,
      }}
    />
  );
}

/** The song playing, along the bottom: OK opens Now playing. */
function NowPlayingStrip({
  music,
  onOpen,
}: {
  music: TvMusicPlayer;
  onOpen: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const { position, duration } = usePosition(
    music.player,
    music.current?.durationSec,
  );
  const track = music.current;
  if (!track) return null;
  return (
    <Pressable
      onPress={onOpen}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.strip, focused && styles.stripFocused]}
    >
      <View
        style={[
          styles.stripProgress,
          { width: `${duration > 0 ? (position / duration) * 100 : 0}%` },
        ]}
      />
      <Artwork track={track} size={56} />
      <View style={styles.flex}>
        <Text style={styles.stripTitle} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.stripArtist} numberOfLines={1}>
          {track.artists.map((a) => a.name).join(", ")}
        </Text>
      </View>
      <Feather
        name={music.playing ? "pause" : "play"}
        size={s(28)}
        color={colors.foreground}
      />
    </Pressable>
  );
}

/** Now playing: the cover, the controls, and Up next or the lyrics beside it. */
function NowPlayingScreen({
  music,
  onVideo,
}: {
  music: TvMusicPlayer;
  onVideo: () => void;
}) {
  const track = music.current;
  const { position, duration } = usePosition(
    music.player,
    music.current?.durationSec,
  );
  const [panel, setPanel] = useState<"next" | "lyrics">("next");
  const utils = trpc.useUtils();
  const saved = trpc.musicLibrary.saved.useQuery(
    { items: track ? [{ kind: track.kind, id: track.id }] : [] },
    { enabled: Boolean(track) },
  );
  const liked = Boolean(track && saved.data?.includes(`song:${track.id}`));
  const lyrics = trpc.music.lyrics.useQuery(
    { videoId: track?.id ?? "" },
    { enabled: Boolean(track) && panel === "lyrics", staleTime: Infinity },
  );
  const like = useCallback(async () => {
    if (!track) return;
    if (liked)
      await trpcClient.musicLibrary.remove.mutate({
        kind: track.kind,
        id: track.id,
      });
    else await trpcClient.musicLibrary.save.mutate({ item: track });
    void utils.musicLibrary.invalidate();
  }, [track, liked, utils]);
  if (!track) return null;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <View style={styles.now}>
      {track.thumbnailUrl ? (
        <Image
          source={{ uri: viaInstance(track.thumbnailUrl) }}
          style={styles.nowBackdrop}
          blurRadius={60}
        />
      ) : null}
      <View style={styles.nowScrim} />
      <View style={styles.nowLeft}>
        <Artwork track={track} size={360} />
        <Text style={styles.nowTitle} numberOfLines={2}>
          {track.title}
        </Text>
        <Text style={styles.nowArtist} numberOfLines={1}>
          {track.artists.map((a) => a.name).join(", ")}
          {track.album ? ` • ${track.album.name}` : ""}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        <View style={styles.times}>
          <Text style={styles.time}>{formatTime(position)}</Text>
          <Text style={styles.time}>{formatTime(duration)}</Text>
        </View>
        <View style={styles.controls}>
          <IconButton
            icon="shuffle"
            onPress={music.toggleShuffle}
            active={music.shuffle}
          />
          <IconButton icon="skip-back" onPress={music.previous} large />
          <IconButton
            icon={music.playing ? "pause" : "play"}
            onPress={music.toggle}
            large
            hasTVPreferredFocus
          />
          <IconButton icon="skip-forward" onPress={music.next} large />
          <IconButton
            icon="repeat"
            text={music.repeat === "one" ? "1" : undefined}
            active={music.repeat !== "off"}
            onPress={() =>
              music.setRepeat(
                music.repeat === "off"
                  ? "all"
                  : music.repeat === "all"
                    ? "one"
                    : "off",
              )
            }
          />
          <IconButton icon="heart" active={liked} onPress={() => void like()} />
          <FocusButton label="Video" icon="film" onPress={onVideo} />
        </View>
        {music.error ? <Text style={styles.error}>{music.error}</Text> : null}
      </View>
      <View style={styles.nowRight}>
        <View style={styles.tabs}>
          <FocusButton
            label="Up next"
            variant={panel === "next" ? "primary" : "ghost"}
            onPress={() => setPanel("next")}
          />
          <FocusButton
            label="Lyrics"
            variant={panel === "lyrics" ? "primary" : "ghost"}
            onPress={() => setPanel("lyrics")}
          />
        </View>
        <ScrollView contentContainerStyle={styles.panel}>
          {panel === "next" ? (
            music.queue.map((t, i) => (
              <MusicTrackRow
                key={`${t.id}-${i}`}
                track={t}
                index={i}
                onPress={music.playAt}
              />
            ))
          ) : lyrics.isLoading ? (
            <Text style={styles.lyrics}>Loading lyrics…</Text>
          ) : lyrics.data ? (
            <>
              <Text style={styles.lyrics}>{lyrics.data.text}</Text>
              {lyrics.data.source ? (
                <Text style={styles.lyricsSource}>{lyrics.data.source}</Text>
              ) : null}
            </>
          ) : (
            <Text style={styles.lyrics}>No lyrics for this song.</Text>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

/** Library: liked songs, what you played, saved albums, playlists and artists. */
function LibraryScreen({
  nav,
  onDepth,
}: {
  nav: Nav;
  onDepth: (depth: number) => void;
}) {
  const songs = trpc.musicLibrary.list.useQuery({ kind: "song" });
  const recent = trpc.musicLibrary.recent.useQuery({ limit: 30 });
  const albums = trpc.musicLibrary.list.useQuery({ kind: "album" });
  const playlists = trpc.musicLibrary.list.useQuery({ kind: "playlist" });
  const artists = trpc.musicLibrary.list.useQuery({ kind: "artist" });
  const music = useTvMusic();
  const [page, setPage] = useState<WebMusicItem | null>(null);
  useEffect(() => onDepth(page ? 1 : 0), [page, onDepth]);

  const playFrom =
    (list: WebMusicItem[], label: string) => (item: WebMusicItem) =>
      nav.playMusic?.(
        list,
        Math.max(
          0,
          list.findIndex((t) => t.id === item.id),
        ),
        label,
      );

  if (page)
    return <SavedPage item={page} onBack={() => setPage(null)} nav={nav} />;
  const rows: Array<
    [string, WebMusicItem[] | undefined, (i: WebMusicItem) => void]
  > = [
    ["Liked songs", songs.data, playFrom(songs.data ?? [], "Liked songs")],
    [
      "Recently played",
      recent.data,
      playFrom(recent.data ?? [], "Recently played"),
    ],
    ["Albums", albums.data, setPage],
    ["Playlists", playlists.data, setPage],
    ["Artists", artists.data, setPage],
  ];
  const empty = rows.every(([, items]) => !items?.length);
  return (
    <ScrollView contentContainerStyle={styles.library}>
      <Text style={styles.heading}>Library</Text>
      {songs.data && songs.data.length > 0 ? (
        <View style={styles.row}>
          <FocusButton
            label="Play liked songs"
            icon="play"
            variant="primary"
            hasTVPreferredFocus
            onPress={() => nav.playMusic?.(songs.data ?? [], 0, "Liked songs")}
          />
          <FocusButton
            label="Shuffle"
            icon="shuffle"
            onPress={() =>
              music.playTracks(songs.data ?? [], 0, "Liked songs", {
                shuffle: true,
              })
            }
          />
        </View>
      ) : null}
      {empty ? (
        <Text style={styles.status}>
          Like songs (the heart in Now playing) and save albums, playlists and
          artists on the web; they show up here.
        </Text>
      ) : null}
      {rows.map(([title, items, onSelect]) =>
        items && items.length > 0 ? (
          <MusicRow
            key={title}
            title={title}
            items={items}
            onSelect={onSelect}
          />
        ) : null,
      )}
    </ScrollView>
  );
}

/** A saved album, playlist or artist, opened from the Library (its YouTube Music page). */
function SavedPage({
  item,
  onBack,
  nav,
}: {
  item: WebMusicItem;
  onBack: () => void;
  nav: Nav;
}) {
  const album = trpc.music.album.useQuery(
    { albumId: item.id },
    { enabled: item.kind === "album" },
  );
  const playlist = trpc.music.playlist.useQuery(
    { playlistId: item.id },
    { enabled: item.kind === "playlist" },
  );
  const artist = trpc.music.artist.useQuery(
    { channelId: item.id },
    { enabled: item.kind === "artist" },
  );
  const tracks =
    item.kind === "album"
      ? (album.data?.tracks ?? [])
      : item.kind === "playlist"
        ? (playlist.data?.tracks ?? [])
        : (artist.data?.shelves.find((sh) =>
            sh.items.every((i) => i.kind === "song" || i.kind === "video"),
          )?.items ?? []);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  return (
    <ScrollView contentContainerStyle={styles.library}>
      <View style={styles.pageHead}>
        <Artwork track={item} size={180} />
        <View style={styles.flex}>
          <Text style={styles.heading}>{item.title}</Text>
          {item.subtitle ? (
            <Text style={styles.stripArtist}>{item.subtitle}</Text>
          ) : null}
          <View style={styles.row}>
            <FocusButton
              label="Play"
              icon="play"
              variant="primary"
              hasTVPreferredFocus
              disabled={tracks.length === 0}
              onPress={() => nav.playMusic?.(tracks, 0, item.title)}
            />
            <FocusButton label="Back" onPress={onBack} />
          </View>
        </View>
      </View>
      {tracks.map((t, i) => (
        <MusicTrackRow
          key={`${t.id}-${i}`}
          track={t}
          index={i}
          numbered={item.kind === "album"}
          onPress={(start) => nav.playMusic?.(tracks, start, item.title)}
        />
      ))}
    </ScrollView>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: "#030303" },
  main: { flex: 1, flexDirection: "row" },
  hidden: { display: "none" },
  flex: { flex: 1 },
  rail: {
    width: 200,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: "rgba(255,255,255,0.08)",
  },
  logo: { width: 170, height: 36, marginBottom: spacing.lg },
  content: { flex: 1 },
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  videoRoot: { flex: 1, backgroundColor: "#000" },
  videoView: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  videoCover: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    // Over the video's surface (which can't be hidden itself) until it shows.
    backgroundColor: "#000",
  },
  videoControls: {
    position: "absolute",
    left: spacing.screen,
    right: spacing.screen,
    bottom: spacing.screen,
    gap: spacing.sm,
  },
  videoTitle: { textAlign: "left" },
  // Kept mounted (focus stays on the controls), just out of sight.
  faded: { opacity: 0 },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: "#212121",
    borderTopWidth: 3,
    borderTopColor: "transparent",
  },
  stripFocused: { borderTopColor: colors.ring, backgroundColor: "#2c2c2c" },
  stripProgress: {
    position: "absolute",
    top: -3,
    left: 0,
    height: 3,
    backgroundColor: "#ff0033",
  },
  stripTitle: {
    color: colors.foreground,
    fontSize: fontSize.base,
    fontWeight: "600",
  },
  stripArtist: { color: colors.mutedForeground, fontSize: fontSize.sm },
  now: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    backgroundColor: "#030303",
    padding: spacing.screen,
    gap: spacing.xl,
  },
  nowBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.35,
  },
  nowScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  nowLeft: {
    flex: 3,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  nowTitle: {
    color: colors.foreground,
    fontSize: fontSize.xxl,
    fontWeight: "700",
    textAlign: "center",
    marginTop: spacing.md,
  },
  nowArtist: { color: colors.mutedForeground, fontSize: fontSize.lg },
  track: {
    width: "80%",
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
    marginTop: spacing.md,
  },
  fill: { height: "100%", backgroundColor: "#ff0033" },
  times: {
    width: "80%",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  time: { color: colors.mutedForeground, fontSize: fontSize.sm },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
  },
  error: { color: colors.destructive, fontSize: fontSize.sm },
  nowRight: { flex: 2, gap: spacing.md },
  tabs: { flexDirection: "row", gap: spacing.sm },
  panel: { gap: 4, paddingBottom: spacing.xl },
  lyrics: { color: colors.foreground, fontSize: fontSize.lg, lineHeight: 30 },
  lyricsSource: {
    color: colors.mutedForeground,
    fontSize: fontSize.sm,
    marginTop: spacing.lg,
  },
  library: { padding: spacing.screen, gap: spacing.lg },
  heading: {
    color: colors.foreground,
    fontSize: fontSize.xxl,
    fontWeight: "700",
  },
  row: { flexDirection: "row", gap: spacing.md },
  status: { color: colors.mutedForeground, fontSize: fontSize.base },
  pageHead: { flexDirection: "row", gap: spacing.lg, alignItems: "flex-end" },
});
