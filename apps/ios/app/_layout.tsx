import { Stack } from "expo-router";
import { useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { ServerSetup } from "@/components/server-setup";
import { KidsRoot } from "@/kids/kids-root";
import { IS_KIDS, IS_MUSIC } from "@/kids/variant";
import { HAS_SERVER } from "@/lib/config";
import { useQuickActions } from "@/lib/home-screen-actions";
import { lockToPortrait } from "@/lib/orientation";
import { MusicRoot } from "@/music/music-root";
import { PlayerOverlay } from "@/player/overlay";
import { flushProgress } from "@/player/store";

/** A link straight to the player still has the tabs beneath it. */
export const unstable_settings = { anchor: "(tabs)" };

/**
 * The tabs, with the player floating over them, YouTube-style (see
 * player/overlay): the full panel, the mini player above the tab bar, or the
 * video alone. It's not a screen, so the one video view moves between those
 * without reloading, and nothing is added to Back.
 */
export default function RootLayout() {
  // No server is built in: a new install asks for one first.
  if (!HAS_SERVER) return <ServerSetup />;
  return IS_KIDS ? <KidsRoot /> : IS_MUSIC ? <MusicRoot /> : <OwnTubeRoot />;
}

function OwnTubeRoot() {
  useQuickActions();
  // iPhone browses in portrait; the expanded player unlocks rotation.
  useEffect(lockToPortrait, []);

  useEffect(() => {
    // iOS may end the app any time after it leaves the foreground.
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") flushProgress();
    });
    return () => subscription.remove();
  }, []);

  return (
    <View style={styles.root}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="player"
          options={{ presentation: "transparentModal", animation: "none" }}
        />
      </Stack>
      <PlayerOverlay />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
