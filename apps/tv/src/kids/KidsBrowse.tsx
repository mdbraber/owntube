import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { UnifiedChannel, UnifiedVideo } from "@web/server/catalog/types";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { LetterKeyboard } from "@/components/LetterKeyboard";
import {
  categoryIcon,
  KidsChannelBubble,
  KidsLogo,
  KidsMessage,
  KidsRoundButton,
  KidsVideoTile,
  kidsColors,
  tint,
} from "@/kids/kids-ui";
import { useKidsAudience } from "@/kids/use-kids-audience";
import { viaInstance } from "@/lib/format";
import { trpc } from "@/lib/trpc-react";
import { createStyles, s } from "@/lib/ui-scale";

const COLUMNS = 4;
const PAD = 48;
const GAP = 28;

export type KidsNav = {
  openVideo: (video: UnifiedVideo) => void;
  openChannel: (channelId: string) => void;
  openSearch: () => void;
  openParents: () => void;
  back: () => void;
};

/** Columns of tiles under a header, D-pad friendly (FlatList grid). */
function useTileWidth(): number {
  const { width } = useWindowDimensions();
  return Math.floor((width - s(PAD) * 2 - s(GAP) * (COLUMNS - 1)) / COLUMNS);
}

function KidsGrid({
  videos,
  header,
  onPress,
  onEndReached,
  footer,
  focusFirst,
}: {
  videos: UnifiedVideo[];
  header: ReactElement;
  onPress: (video: UnifiedVideo) => void;
  onEndReached?: () => void;
  footer?: ReactElement | null;
  focusFirst?: boolean;
}) {
  const tile = useTileWidth();
  return (
    <FlatList
      data={videos}
      key={COLUMNS}
      numColumns={COLUMNS}
      keyExtractor={(v) => v.videoId}
      ListHeaderComponent={header}
      ListFooterComponent={footer ?? undefined}
      columnWrapperStyle={styles.columns}
      contentContainerStyle={styles.gridContent}
      renderItem={({ item, index }) => (
        <KidsVideoTile
          video={item}
          width={tile}
          onPress={onPress}
          hasTVPreferredFocus={focusFirst && index === 0}
        />
      )}
      onEndReached={onEndReached}
      onEndReachedThreshold={1.5}
      removeClippedSubviews={false}
      initialNumToRender={8}
      windowSize={5}
    />
  );
}

/** The logo, then search and the parents' lock on the right. */
function TopBar({ nav, back }: { nav: KidsNav; back?: boolean }) {
  const status = trpc.kids.status.useQuery(undefined, { staleTime: 60_000 });
  return (
    <View style={styles.topBar}>
      {back ? (
        <KidsRoundButton icon="arrow-left" label="Back" onPress={nav.back} />
      ) : null}
      <KidsLogo />
      <View style={{ flex: 1 }} />
      {status.data?.searchEnabled !== false ? (
        <KidsRoundButton
          icon="magnify"
          label="Search"
          onPress={nav.openSearch}
        />
      ) : null}
      <KidsRoundButton icon="lock" label="Parents" onPress={nav.openParents} />
    </View>
  );
}

/** The home screen: YouTube Kids' categories as big round buttons, and the open one's videos. */
export function KidsHomeScreen({
  nav,
  category,
  onCategory,
}: {
  nav: KidsNav;
  /** The open category's params (kept by the app across screens). */
  category: string | undefined;
  onCategory: (params: string) => void;
}) {
  const audience = useKidsAudience();
  const home = trpc.kids.home.useQuery(
    { ...(category ? { category } : {}), audience },
    {
      enabled: audience !== undefined,
      staleTime: 10 * 60_000,
      placeholderData: (previous) => previous,
    },
  );
  const data = home.data;
  const open = data?.categories.find((c) => c.key === data.category);
  const videos = useMemo(
    () => [
      ...(data?.playlists ?? []).flatMap((p): UnifiedVideo[] =>
        p.firstVideoId
          ? [
              {
                videoId: p.firstVideoId,
                title: p.title,
                ...(p.thumbnailUrl ? { thumbnailUrl: p.thumbnailUrl } : {}),
                ...(p.channelName ? { channelName: p.channelName } : {}),
                isShort: false,
              },
            ]
          : [],
      ),
      ...(data?.videos ?? []),
    ],
    [data],
  );

  const header = (
    <View>
      <TopBar nav={nav} />
      <View style={styles.categories}>
        {(data?.categories ?? []).map((c, i) => (
          <CategoryButton
            key={c.key}
            title={c.title}
            icon={categoryIcon(c.key)}
            color={c.color ?? kidsColors.blue}
            active={c.key === data?.category}
            hasTVPreferredFocus={!category && i === 0}
            onPress={() => onCategory(c.params)}
          />
        ))}
      </View>
      {data && data.channels.length > 0 ? (
        <ChannelRow channels={data.channels} onPress={nav.openChannel} />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: tint(open?.color) }]}>
      {home.isError && !data ? (
        <>
          {header}
          <KidsMessage
            title="Oops!"
            detail="YouTube Kids didn't answer. Try again in a moment."
          />
        </>
      ) : !data ? (
        <>
          {header}
          <ActivityIndicator
            size="large"
            color={kidsColors.blue}
            style={styles.spinner}
          />
        </>
      ) : (
        <KidsGrid
          videos={videos}
          header={header}
          onPress={nav.openVideo}
          focusFirst={Boolean(category)}
        />
      )}
    </View>
  );
}

function CategoryButton({
  title,
  icon,
  color,
  active,
  onPress,
  hasTVPreferredFocus,
}: {
  title: string;
  icon: ReturnType<typeof categoryIcon>;
  color: string;
  active: boolean;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={[styles.category, (focused || active) && styles.categoryUp]}
    >
      <View
        style={[
          styles.categoryCircle,
          { backgroundColor: color },
          active && styles.categoryActive,
          focused && styles.categoryFocused,
        ]}
      >
        <MaterialCommunityIcons name={icon} size={s(56)} color="white" />
      </View>
      <Text style={[styles.categoryTitle, active && styles.categoryTitleOn]}>
        {title}
      </Text>
    </Pressable>
  );
}

function ChannelRow({
  channels,
  onPress,
}: {
  channels: UnifiedChannel[];
  onPress: (channelId: string) => void;
}) {
  const press = useCallback(
    (c: UnifiedChannel) => onPress(c.channelId),
    [onPress],
  );
  return (
    <FlatList
      horizontal
      data={channels}
      keyExtractor={(c) => c.channelId}
      renderItem={({ item }) => (
        <KidsChannelBubble channel={item} onPress={press} />
      )}
      contentContainerStyle={styles.channelRow}
      showsHorizontalScrollIndicator={false}
      removeClippedSubviews={false}
    />
  );
}

/** A channel: its banner and name, then its videos YouTube Kids approved. */
export function KidsChannelScreen({
  nav,
  channelId,
}: {
  nav: KidsNav;
  channelId: string;
}) {
  const audience = useKidsAudience();
  const page = trpc.kids.channel.useInfiniteQuery(
    { channelId, audience },
    {
      enabled: audience !== undefined,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
    },
  );
  const first = page.data?.pages[0];
  const videos = useMemo(() => {
    const seen = new Set<string>();
    return (page.data?.pages ?? [])
      .flatMap((p) => p.videos)
      .filter((v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId)));
  }, [page.data?.pages]);

  const header = (
    <View>
      <TopBar nav={nav} back />
      {first ? (
        <View style={styles.channelHead}>
          {first.channel.avatarUrl ? (
            <Image
              source={{ uri: viaInstance(first.channel.avatarUrl) }}
              style={styles.channelAvatar}
            />
          ) : null}
          <Text style={styles.channelName}>{first.channel.name}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: tint(kidsColors.blue) }]}>
      {page.isError ? (
        <>
          {header}
          <KidsMessage title="Oops!" detail="This channel isn't here now." />
        </>
      ) : !first ? (
        <>
          {header}
          <ActivityIndicator
            size="large"
            color={kidsColors.blue}
            style={styles.spinner}
          />
        </>
      ) : (
        <KidsGrid
          videos={videos}
          header={header}
          onPress={nav.openVideo}
          focusFirst
          onEndReached={() => {
            if (page.hasNextPage && !page.isFetchingNextPage)
              void page.fetchNextPage();
          }}
        />
      )}
    </View>
  );
}

/** Search on a big letter keyboard; results below it. */
export function KidsSearchScreen({ nav }: { nav: KidsNav }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const audience = useKidsAudience();
  const results = trpc.kids.search.useInfiniteQuery(
    { q: query, audience },
    {
      enabled: query.length > 0 && audience !== undefined,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
    },
  );
  const videos = useMemo(() => {
    const seen = new Set<string>();
    return (results.data?.pages ?? [])
      .flatMap((p) => p.videos)
      .filter((v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId)));
  }, [results.data?.pages]);
  const channels = results.data?.pages[0]?.channels ?? [];

  const header = (
    <View>
      <TopBar nav={nav} back />
      <View style={styles.searchBox}>
        <Text style={[styles.searchText, !text && styles.searchPlaceholder]}>
          {text || "Type to search"}
        </Text>
      </View>
      <View style={styles.keyboard}>
        <LetterKeyboard
          hasTVPreferredFocus
          onKey={(c) => setText((t) => (t + c).slice(0, 60))}
          onDelete={() => setText((t) => t.slice(0, -1))}
          onClear={() => setText("")}
          onSubmit={() => setQuery(text.trim())}
        />
      </View>
      {channels.length > 0 ? (
        <ChannelRow channels={channels} onPress={nav.openChannel} />
      ) : null}
      {query && results.isLoading ? (
        <ActivityIndicator
          size="large"
          color={kidsColors.blue}
          style={styles.spinner}
        />
      ) : query && results.isSuccess && videos.length === 0 ? (
        <KidsMessage title="Nothing found" detail="Try another word!" />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: tint("#39A695") }]}>
      <KidsGrid
        videos={videos}
        header={header}
        onPress={nav.openVideo}
        onEndReached={() => {
          if (results.hasNextPage && !results.isFetchingNextPage)
            void results.fetchNextPage();
        }}
      />
    </View>
  );
}

const styles = createStyles({
  screen: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    paddingHorizontal: PAD,
    paddingTop: 36,
    paddingBottom: 12,
  },
  categories: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 40,
    paddingVertical: 16,
  },
  category: { alignItems: "center", gap: 10 },
  categoryUp: { transform: [{ scale: 1.08 }] },
  categoryCircle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 7,
    borderColor: "transparent",
  },
  categoryActive: { borderColor: kidsColors.white },
  categoryFocused: { borderColor: kidsColors.ink },
  categoryTitle: {
    color: kidsColors.sub,
    fontSize: 24,
    fontWeight: "900",
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  categoryTitleOn: {
    color: kidsColors.ink,
    backgroundColor: kidsColors.white,
    borderRadius: 999,
    overflow: "hidden",
  },
  channelRow: { gap: 28, paddingHorizontal: PAD, paddingVertical: 16 },
  columns: { gap: GAP, paddingHorizontal: PAD },
  gridContent: { gap: 36, paddingBottom: 80 },
  spinner: { marginTop: 60 },
  channelHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    paddingHorizontal: PAD,
    paddingVertical: 20,
  },
  channelAvatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 6,
    borderColor: kidsColors.white,
  },
  channelName: { color: kidsColors.ink, fontSize: 40, fontWeight: "900" },
  searchBox: {
    marginHorizontal: PAD,
    marginTop: 10,
    backgroundColor: kidsColors.white,
    borderRadius: 999,
    paddingHorizontal: 32,
    paddingVertical: 16,
  },
  searchText: { color: kidsColors.ink, fontSize: 30, fontWeight: "900" },
  searchPlaceholder: { color: "#94A3B8" },
  keyboard: { paddingHorizontal: PAD, paddingVertical: 16 },
});
