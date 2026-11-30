import { memo, useCallback, useRef, useState } from "react";
import {
  FlatList,
  Image,
  type ListRenderItem,
  Pressable,
  Text,
  View,
} from "react-native";
import { viaInstance } from "@/lib/format";
import { artistLine, type MusicItem } from "@/lib/music";
import { TVFocusGuideView } from "@/lib/tv-focus";
import { createStyles, s } from "@/lib/ui-scale";
import { colors, focus, fontSize, radius, spacing } from "@/theme";

/** Square covers, a bit wider than a third of a video card's height again. */
const COVER = 176;
const WIDE_WIDTH = 264;
const WIDE_HEIGHT = 148;

/**
 * A titled row of music tiles: covers for albums and playlists, round photos
 * for artists, 16:9 stills for videos. Focus slides the row as VideoRow does.
 */
export const MusicRow = memo(function MusicRow({
  title,
  items,
  onSelect,
  preferFirstFocus,
  onTileFocus,
}: {
  title?: string;
  items: MusicItem[];
  onSelect: (item: MusicItem) => void;
  preferFirstFocus?: boolean;
  /** A tile took focus: lets the page bring the row into view. */
  onTileFocus?: () => void;
}) {
  const listRef = useRef<FlatList<MusicItem>>(null);
  const widthRef = useRef(0);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onTileFocusRef = useRef(onTileFocus);
  onTileFocusRef.current = onTileFocus;

  const handleFocus = useCallback((index: number) => {
    if (widthRef.current > 0)
      listRef.current?.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0,
      });
    onTileFocusRef.current?.();
  }, []);
  const handlePress = useCallback(
    (item: MusicItem) => onSelectRef.current(item),
    [],
  );
  const renderItem = useCallback<ListRenderItem<MusicItem>>(
    ({ item, index }) => (
      <MusicTile
        item={item}
        index={index}
        onPress={handlePress}
        onFocus={handleFocus}
        hasTVPreferredFocus={preferFirstFocus && index === 0}
      />
    ),
    [handlePress, handleFocus, preferFirstFocus],
  );

  return (
    <View style={styles.row}>
      {title ? <Text style={styles.heading}>{title}</Text> : null}
      <TVFocusGuideView autoFocus trapFocusRight>
        <FlatList
          ref={listRef}
          onLayout={(e) => {
            widthRef.current = e.nativeEvent.layout.width;
          }}
          horizontal
          data={items}
          keyExtractor={(item, i) => `${item.kind}:${item.id}:${i}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.list}
          removeClippedSubviews={false}
          initialNumToRender={6}
          windowSize={3}
          renderItem={renderItem}
          onScrollToIndexFailed={() => {}}
        />
      </TVFocusGuideView>
    </View>
  );
});

const MusicTile = memo(function MusicTile({
  item,
  index,
  onPress,
  onFocus,
  hasTVPreferredFocus,
}: {
  item: MusicItem;
  index: number;
  onPress: (item: MusicItem) => void;
  onFocus: (index: number) => void;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const round = item.kind === "artist";
  const wide = item.kind === "video";
  const imageStyle = wide ? styles.wide : round ? styles.round : styles.cover;
  const line = item.kind === "artist" ? item.subtitle : artistLine(item);
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={() => {
        setFocused(true);
        onFocus(index);
      }}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(item)}
      style={[styles.tile, { width: s(wide ? WIDE_WIDTH : COVER) + 6 }]}
    >
      <View
        style={[
          styles.frame,
          round && styles.frameRound,
          focused && styles.frameFocused,
        ]}
      >
        <Image
          source={
            item.thumbnailUrl
              ? { uri: viaInstance(item.thumbnailUrl) }
              : undefined
          }
          style={[imageStyle, styles.image]}
          resizeMethod="resize"
        />
      </View>
      <Text
        style={[
          styles.title,
          focused && styles.titleFocused,
          round && styles.center,
        ]}
        numberOfLines={2}
      >
        {item.title}
      </Text>
      {line ? (
        <Text
          style={[styles.subtitle, round && styles.center]}
          numberOfLines={1}
        >
          {line}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = createStyles({
  row: { gap: spacing.sm, overflow: "visible" },
  heading: {
    color: colors.cardTitle,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  list: { gap: spacing.md, paddingVertical: 6, paddingHorizontal: 3 },
  tile: { gap: spacing.xs },
  frame: {
    borderRadius: radius.card + 3,
    borderWidth: focus.borderWidth,
    borderColor: "transparent",
    alignSelf: "flex-start",
  },
  frameRound: { borderRadius: 999, alignSelf: "center" },
  frameFocused: { borderColor: colors.ring },
  image: { backgroundColor: colors.muted },
  cover: { width: COVER, height: COVER, borderRadius: radius.card },
  round: { width: COVER, height: COVER, borderRadius: COVER / 2 },
  wide: { width: WIDE_WIDTH, height: WIDE_HEIGHT, borderRadius: radius.card },
  title: {
    color: colors.cardTitle,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  titleFocused: { color: colors.foreground },
  subtitle: { color: colors.mutedForeground, fontSize: 12 },
  center: { textAlign: "center" },
});
