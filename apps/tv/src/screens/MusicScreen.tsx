import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Image, ScrollView, Text, View } from "react-native";
import { FocusButton } from "@/components/FocusButton";
import { LetterKeyboard } from "@/components/LetterKeyboard";
import { MusicRow } from "@/components/MusicRow";
import { MusicTrackRow } from "@/components/MusicTrackRow";
import { viaInstance } from "@/lib/format";
import {
  type MusicItem,
  type MusicPage,
  pageOf,
  playTracks,
  shuffled,
  startRadio,
} from "@/lib/music";
import type { Nav } from "@/lib/navigation";
import { useRowScroll } from "@/lib/row-scroll";
import { useActiveBackHandler, useScreenActive } from "@/lib/screen-active";
import { trpc } from "@/lib/trpc-react";
import { type TVFocusGuide, TVFocusGuideView } from "@/lib/tv-focus";
import { createStyles } from "@/lib/ui-scale";
import { colors, fontSize, radius, spacing } from "@/theme";

/** How long typing has to pause before music search follows it. */
const SEARCH_DELAY_MS = 700;
const STALE = 30 * 60_000;

/**
 * YouTube Music: its shelves, moods and genres, and search; albums,
 * playlists, artists and moods open as pages over it (Back steps out one at a
 * time). Tracks play in the ordinary player with the list they came from as
 * their context, so Next and autoplay walk the album, playlist or radio.
 */
export function MusicScreen({
  nav,
  onDepth,
}: {
  nav: Nav;
  /** How many pages are open over the overview (OwnTube Music's Back key). */
  onDepth?: (depth: number) => void;
}) {
  const [pages, setPages] = useState<MusicPage[]>([]);
  useEffect(() => onDepth?.(pages.length), [pages.length, onDepth]);
  const page = pages[pages.length - 1];
  const homeRef = useRef<TVFocusGuide>(null);

  const open = useCallback(
    (next: MusicPage) => setPages((stack) => [...stack, next]),
    [],
  );
  // A tile opens its page; a track starts its radio.
  const select = useCallback(
    (item: MusicItem) => {
      const target = pageOf(item);
      if (target) open(target);
      else void startRadio(nav, item);
    },
    [nav, open],
  );

  /** Each stacked page's focus guide, which remembers what was focused in it. */
  const pageRefs = useRef<(TVFocusGuide | null)[]>([]);
  useActiveBackHandler(() => {
    if (pages.length === 0) return false;
    const below =
      pages.length === 1
        ? homeRef
        : { current: pageRefs.current[pages.length - 2] };
    setPages((stack) => stack.slice(0, -1));
    // Focus returns to what opened the page (a tile, a row), once it shows again.
    setTimeout(() => below.current?.requestTVFocus?.(), 0);
    return true;
  });

  return (
    <View style={styles.screen}>
      {/* Every page in the stack stays mounted, only the top one shown, so
          Back finds the one beneath as it was (search query, scroll). */}
      {pages.map((p, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a stack position is the page's identity.
          key={i}
          style={[styles.screen, i !== pages.length - 1 && styles.hidden]}
        >
          <TVFocusGuideView
            ref={(view) => {
              pageRefs.current[i] = view;
            }}
            autoFocus
            style={styles.screen}
          >
            <PageView page={p} nav={nav} select={select} />
          </TVFocusGuideView>
        </View>
      ))}
      {/* The overview stays mounted under a page, so Back finds it as it
          was. Hidden through a plain View: display:none on the focus guide
          itself is not honoured. */}
      <View style={[styles.screen, page ? styles.hidden : null]}>
        <TVFocusGuideView ref={homeRef} autoFocus style={styles.screen}>
          <MusicHome open={open} select={select} />
        </TVFocusGuideView>
      </View>
    </View>
  );
}

function PageView({
  page,
  nav,
  select,
}: {
  page: MusicPage;
  nav: Nav;
  select: (item: MusicItem) => void;
}) {
  switch (page.kind) {
    case "album":
    case "playlist":
      return <CollectionPage kind={page.kind} id={page.id} nav={nav} />;
    case "artist":
      return <ArtistPage channelId={page.id} nav={nav} select={select} />;
    case "mood":
      return (
        <MoodPage params={page.params} title={page.title} select={select} />
      );
    case "search":
      return <SearchPage nav={nav} select={select} />;
  }
}

/** Search and the moods up top, then YouTube Music's shelves. */
function MusicHome({
  open,
  select,
}: {
  open: (page: MusicPage) => void;
  select: (item: MusicItem) => void;
}) {
  const subscribed = useScreenActive();
  const home = trpc.music.home.useQuery(undefined, {
    staleTime: STALE,
    subscribed,
  });
  const moods = trpc.music.moods.useQuery(undefined, {
    staleTime: 6 * 60 * 60_000,
    subscribed,
  });
  const { scrollRef, onRowLayout, scrollToRow, scrollToTop } = useRowScroll();

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.heading}>Music</Text>
      <TVFocusGuideView autoFocus trapFocusRight>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <FocusButton
            label="Search music"
            variant="primary"
            hasTVPreferredFocus
            onPress={() => open({ kind: "search" })}
            onFocusChange={(f) => f && scrollToTop()}
          />
          {(moods.data?.groups[0]?.moods ?? []).map((m) => (
            <FocusButton
              key={m.params}
              label={m.title}
              onPress={() =>
                open({ kind: "mood", params: m.params, title: m.title })
              }
              onFocusChange={(f) => f && scrollToTop()}
            />
          ))}
        </ScrollView>
      </TVFocusGuideView>
      {moods.data?.groups.slice(1).map((group) => (
        <View
          key={group.title}
          onLayout={(e) => onRowLayout(`moods:${group.title}`, e)}
        >
          <TVFocusGuideView autoFocus trapFocusRight>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {group.moods.map((m) => (
                <FocusButton
                  key={m.params}
                  label={m.title}
                  onPress={() =>
                    open({ kind: "mood", params: m.params, title: m.title })
                  }
                  onFocusChange={(f) => f && scrollToTop()}
                />
              ))}
            </ScrollView>
          </TVFocusGuideView>
        </View>
      ))}
      {home.isPending ? (
        <Text style={styles.status}>Loading music…</Text>
      ) : null}
      {home.isError ? (
        <Text style={styles.status}>Could not load music.</Text>
      ) : null}
      {home.data?.shelves.map((shelf, i) => {
        const key = `${shelf.title}-${i}`;
        return (
          <View key={key} onLayout={(e) => onRowLayout(key, e)}>
            <MusicRow
              title={shelf.title}
              items={shelf.items}
              onSelect={select}
              onTileFocus={() => scrollToRow(key)}
            />
          </View>
        );
      })}
    </ScrollView>
  );
}

/** An album or a playlist: cover and Play / Shuffle / Radio, then the tracks. */
function CollectionPage({
  kind,
  id,
  nav,
}: {
  kind: "album" | "playlist";
  id: string;
  nav: Nav;
}) {
  const album = trpc.music.album.useQuery(
    { albumId: id },
    { staleTime: STALE, enabled: kind === "album" },
  );
  const playlist = trpc.music.playlist.useQuery(
    { playlistId: id },
    { staleTime: STALE, enabled: kind === "playlist" },
  );
  const query = kind === "album" ? album : playlist;
  const c = query.data;
  if (!c)
    return (
      <Text style={[styles.status, styles.pagePadding]}>
        {query.isError ? `Could not load this ${kind}.` : "Loading…"}
      </Text>
    );
  const play = (start: number) => playTracks(nav, c.tracks, start, c.title);
  const first = c.tracks[0];
  return (
    <FlatList
      data={c.tracks}
      keyExtractor={(t, i) => `${t.id}-${i}`}
      contentContainerStyle={styles.listContent}
      ItemSeparatorComponent={TrackGap}
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      ListHeaderComponent={
        <View style={styles.header}>
          {c.thumbnailUrl ? (
            <Image
              source={{ uri: viaInstance(c.thumbnailUrl) }}
              style={styles.cover}
              resizeMethod="resize"
            />
          ) : null}
          <View style={styles.headerCopy}>
            {c.subtitle ? (
              <Text style={styles.kicker}>{c.subtitle}</Text>
            ) : null}
            <Text style={styles.title} numberOfLines={2}>
              {c.title}
            </Text>
            {c.artists.length > 0 ? (
              <Text style={styles.byline} numberOfLines={1}>
                {c.artists.map((a) => a.name).join(", ")}
              </Text>
            ) : null}
            {c.secondSubtitle ? (
              <Text style={styles.meta}>{c.secondSubtitle}</Text>
            ) : null}
            <TVFocusGuideView autoFocus trapFocusRight style={styles.buttons}>
              <FocusButton
                label="Play"
                variant="primary"
                hasTVPreferredFocus
                disabled={!first}
                onPress={() => play(0)}
              />
              <FocusButton
                label="Shuffle"
                disabled={!first}
                onPress={() =>
                  playTracks(
                    nav,
                    shuffled(c.tracks),
                    0,
                    `${c.title} (shuffled)`,
                  )
                }
              />
              {first ? (
                <FocusButton
                  label="Radio"
                  onPress={() => void startRadio(nav, first)}
                />
              ) : null}
            </TVFocusGuideView>
          </View>
        </View>
      }
      renderItem={({ item, index }) => (
        <MusicTrackRow
          track={item}
          index={index}
          numbered={kind === "album"}
          showAlbum={kind === "playlist"}
          onPress={play}
          onLongPress={(i) => {
            const t = c.tracks[i];
            if (t) void startRadio(nav, t);
          }}
        />
      )}
      ListFooterComponent={
        c.tracks.length > 0 ? (
          <Text style={styles.hint}>Hold OK on a track for its radio.</Text>
        ) : (
          <Text style={styles.status}>No tracks.</Text>
        )
      }
    />
  );
}

/** An artist: photo and Play / Radio, top songs, then albums, singles and more. */
function ArtistPage({
  channelId,
  nav,
  select,
}: {
  channelId: string;
  nav: Nav;
  select: (item: MusicItem) => void;
}) {
  const query = trpc.music.artist.useQuery({ channelId }, { staleTime: STALE });
  const { scrollRef, onRowLayout, scrollToRow, scrollToTop } = useRowScroll();
  const data = query.data;
  if (!data)
    return (
      <Text style={[styles.status, styles.pagePadding]}>
        {query.isError ? "Could not load this artist." : "Loading…"}
      </Text>
    );
  const { artist, shelves } = data;
  const first = shelves[0];
  const topSongs =
    first?.items.every((i) => i.kind === "song" || i.kind === "video") === true
      ? first
      : undefined;
  const rest = shelves.filter((s) => s !== topSongs);
  const label = artist.name;
  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.banner}>
        {artist.imageUrl ? (
          <Image
            source={{ uri: viaInstance(artist.imageUrl) }}
            style={styles.bannerImage}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.bannerScrim}>
          <Text style={styles.title}>{artist.name}</Text>
          <TVFocusGuideView autoFocus trapFocusRight style={styles.buttons}>
            {topSongs ? (
              <FocusButton
                label="Play"
                variant="primary"
                hasTVPreferredFocus
                onPress={() => playTracks(nav, topSongs.items, 0, label)}
                onFocusChange={(f) => f && scrollToTop()}
              />
            ) : null}
            {topSongs?.items[0] ? (
              <FocusButton
                label="Radio"
                onPress={() =>
                  topSongs.items[0] && void startRadio(nav, topSongs.items[0])
                }
                onFocusChange={(f) => f && scrollToTop()}
              />
            ) : null}
          </TVFocusGuideView>
        </View>
      </View>
      {artist.description ? (
        <Text style={styles.description} numberOfLines={3}>
          {artist.description}
        </Text>
      ) : null}
      {topSongs ? (
        <View onLayout={(e) => onRowLayout("top", e)} style={styles.tracks}>
          <Text style={styles.rowHeading}>{topSongs.title}</Text>
          {topSongs.items.map((t, i) => (
            <MusicTrackRow
              key={`${t.id}-${i}`}
              track={t}
              index={i}
              onPress={(start) => playTracks(nav, topSongs.items, start, label)}
              onLongPress={(at) => {
                const track = topSongs.items[at];
                if (track) void startRadio(nav, track);
              }}
              onFocus={() => scrollToRow("top")}
            />
          ))}
        </View>
      ) : null}
      {rest.map((shelf, i) => {
        const key = `${shelf.title}-${i}`;
        return (
          <View key={key} onLayout={(e) => onRowLayout(key, e)}>
            <MusicRow
              title={shelf.title}
              items={shelf.items}
              onSelect={select}
              onTileFocus={() => scrollToRow(key)}
            />
          </View>
        );
      })}
    </ScrollView>
  );
}

/** A mood's or genre's shelves. */
function MoodPage({
  params,
  title,
  select,
}: {
  params: string;
  title: string;
  select: (item: MusicItem) => void;
}) {
  const query = trpc.music.mood.useQuery({ params }, { staleTime: STALE });
  const { scrollRef, onRowLayout, scrollToRow } = useRowScroll();
  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.heading}>{title}</Text>
      {!query.data ? (
        <Text style={styles.status}>
          {query.isError ? "Could not load this page." : "Loading…"}
        </Text>
      ) : null}
      {query.data?.shelves.map((shelf, i) => {
        const key = `${shelf.title}-${i}`;
        return (
          <View key={key} onLayout={(e) => onRowLayout(key, e)}>
            <MusicRow
              title={shelf.title}
              items={shelf.items}
              onSelect={select}
              preferFirstFocus={i === 0}
              onTileFocus={() => scrollToRow(key)}
            />
          </View>
        );
      })}
    </ScrollView>
  );
}

/**
 * Music search: the on-page keyboard on the left, results on the right that
 * follow the query as it is typed (songs as a list, then artists, albums,
 * playlists and videos as rows).
 */
function SearchPage({
  nav,
  select,
}: {
  nav: Nav;
  select: (item: MusicItem) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const q = text.trim();
    if (!q) return;
    const timer = setTimeout(() => setQuery(q), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const results = trpc.music.search.useQuery(
    { q: query },
    { enabled: query.length > 0, staleTime: STALE },
  );
  const { scrollRef, onRowLayout, scrollToRow, scrollToTop } = useRowScroll();
  const r = results.data;
  const top = r?.top ?? null;
  // The top result leads the row of its own kind (a top song leads Songs).
  const lead = (kind: MusicItem["kind"], items: MusicItem[]) =>
    top?.kind === kind ? [top, ...items] : items;
  const rows: { title: string; items: MusicItem[] }[] = r
    ? [
        { title: "Artists", items: lead("artist", r.artists) },
        { title: "Albums", items: lead("album", r.albums) },
        { title: "Playlists", items: lead("playlist", r.playlists) },
        { title: "Videos", items: lead("video", r.videos) },
      ].filter((row) => row.items.length > 0)
    : [];
  const songs = r ? lead("song", r.songs) : [];
  const hasResults = songs.length > 0 || rows.length > 0;
  const [resultsBox, setResultsBox] = useState<TVFocusGuide | null>(null);
  // Stable, so React doesn't detach and reattach it (and set state) each render.
  const resultsRef = useCallback(
    (view: TVFocusGuide | null) => setResultsBox(view),
    [],
  );

  return (
    <View style={styles.searchPage}>
      <View style={styles.searchSide}>
        <Text style={styles.heading}>Search music</Text>
        <View style={styles.queryBox}>
          <Text
            style={[styles.queryText, !text && styles.queryPlaceholder]}
            numberOfLines={1}
          >
            {text || "Songs, albums, artists"}
          </Text>
        </View>
        <LetterKeyboard
          hasTVPreferredFocus
          onKey={(c) => setText((t) => t + c)}
          onDelete={() => setText((t) => t.slice(0, -1))}
          onClear={() => setText("")}
          onSubmit={() => setQuery(text.trim())}
        />
        {/* The keyboard keeps Right to itself; Down from its bottom keys
            lands here and is sent on into the results. */}
        <TVFocusGuideView
          destinations={resultsBox && hasResults ? [resultsBox] : []}
          style={styles.toResults}
        >
          {resultsBox && hasResults ? (
            <Text style={styles.hint}>Down for the results</Text>
          ) : null}
        </TVFocusGuideView>
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.searchResults}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <TVFocusGuideView
          ref={resultsRef}
          autoFocus
          style={styles.resultsGuide}
        >
          {!query ? (
            <Text style={styles.status}>Type to search YouTube Music.</Text>
          ) : results.isPending ? (
            <Text style={styles.status}>Searching…</Text>
          ) : results.isError ? (
            <Text style={styles.status}>Could not search right now.</Text>
          ) : songs.length === 0 && rows.length === 0 ? (
            <Text style={styles.status}>Nothing found for “{query}”.</Text>
          ) : null}
          {songs.length > 0 ? (
            <View
              onLayout={(e) => onRowLayout("songs", e)}
              style={styles.tracks}
            >
              <Text style={styles.rowHeading}>Songs</Text>
              {songs.slice(0, 6).map((t, i) => (
                <MusicTrackRow
                  key={`${t.id}-${i}`}
                  track={t}
                  index={i}
                  onPress={(at) => {
                    const track = songs[at];
                    if (track) void startRadio(nav, track);
                  }}
                  onFocus={() => scrollToTop()}
                />
              ))}
            </View>
          ) : null}
          {rows.map((row) => (
            <View key={row.title} onLayout={(e) => onRowLayout(row.title, e)}>
              <MusicRow
                title={row.title}
                items={row.items}
                onSelect={select}
                onTileFocus={() => scrollToRow(row.title)}
              />
            </View>
          ))}
        </TVFocusGuideView>
      </ScrollView>
    </View>
  );
}

function TrackGap() {
  return <View style={styles.trackGap} />;
}

const COVER = 220;

const styles = createStyles({
  screen: { flex: 1 },
  // display:none also keeps the hidden overview out of D-pad focus search.
  hidden: { display: "none" },
  content: {
    gap: spacing.xl,
    paddingTop: spacing.sm,
    paddingHorizontal: 8,
    paddingBottom: spacing.screen,
  },
  pagePadding: { padding: spacing.lg },
  /** A track list: rows close together, unlike a page of shelves. */
  listContent: {
    paddingTop: spacing.sm,
    paddingHorizontal: 8,
    paddingBottom: spacing.screen,
  },
  trackGap: { height: 2 },
  heading: {
    color: colors.foreground,
    fontSize: fontSize.xxl,
    fontWeight: "700",
  },
  chips: { gap: spacing.sm, paddingVertical: 6, paddingHorizontal: 3 },
  status: { color: colors.mutedForeground, fontSize: fontSize.md },
  hint: {
    color: colors.mutedForeground,
    fontSize: fontSize.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.xl,
    marginBottom: spacing.lg,
  },
  cover: {
    width: COVER,
    height: COVER,
    borderRadius: radius.card,
    backgroundColor: colors.muted,
  },
  headerCopy: { flex: 1, gap: spacing.xs },
  kicker: {
    color: colors.mutedForeground,
    fontSize: fontSize.sm,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.5,
  },
  title: {
    color: colors.foreground,
    fontSize: fontSize.xxl,
    fontWeight: "800",
  },
  byline: {
    color: colors.foreground,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  meta: { color: colors.mutedForeground, fontSize: fontSize.sm },
  buttons: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  banner: {
    height: 300,
    borderRadius: radius.card,
    overflow: "hidden",
    backgroundColor: colors.muted,
    justifyContent: "flex-end",
  },
  bannerImage: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  bannerScrim: {
    padding: spacing.lg,
    gap: spacing.xs,
    backgroundColor: colors.overlay,
  },
  description: {
    color: colors.mutedForeground,
    fontSize: fontSize.sm,
    maxWidth: 900,
  },
  tracks: { gap: 2 },
  rowHeading: {
    color: colors.cardTitle,
    fontSize: fontSize.md,
    fontWeight: "600",
    marginBottom: spacing.xs,
  },
  searchPage: { flex: 1, flexDirection: "row", gap: spacing.xl },
  searchSide: { gap: spacing.md, paddingTop: spacing.sm, paddingLeft: 8 },
  queryBox: {
    borderRadius: radius.shell,
    backgroundColor: colors.surfaceStrongSolid,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  queryText: { color: colors.foreground, fontSize: fontSize.lg },
  queryPlaceholder: { color: colors.mutedForeground },
  searchResults: { flex: 1 },
  resultsGuide: { gap: spacing.xl },
  toResults: { flex: 1, width: "100%" },
});
