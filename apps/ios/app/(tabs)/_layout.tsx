import { Tabs, useSegments } from "expo-router";
import { useEffect } from "react";
import { type ColorValue, StyleSheet, useColorScheme } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sym as SymbolView } from "@/components/sym";
import { setCurrentTab } from "@/lib/current-tab";
import { TAB_BAR_HEIGHT } from "@/lib/layout";

type Symbol = Parameters<typeof SymbolView>[0]["name"];

function icon(name: Symbol, selected: Symbol) {
  return ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    <SymbolView name={focused ? selected : name} tintColor={color} size={24} />
  );
}

/**
 * The tabs, YouTube-style: a plain bar (not Liquid Glass) with an icon and a
 * label per tab, each tab with its own navigation stack. The player floats
 * over them (see player/overlay): the mini player just above this bar, whose
 * height it knows (TAB_BAR_HEIGHT).
 */
export default function TabsLayout() {
  const segments = useSegments() as string[];
  useEffect(() => {
    if (segments[0] === "(tabs)") setCurrentTab(segments[1]);
  }, [segments]);
  const dark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: dark ? "#fff" : "#0f0f0f",
        tabBarInactiveTintColor: dark ? "#fff" : "#0f0f0f",
        tabBarLabelStyle: styles.label,
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + insets.bottom,
          backgroundColor: dark ? "#0f0f0f" : "#fff",
          borderTopColor: dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)",
          borderTopWidth: StyleSheet.hairlineWidth,
        },
      }}
    >
      <Tabs.Screen
        name="(home)"
        options={{ title: "Home", tabBarIcon: icon("house", "house.fill") }}
      />
      <Tabs.Screen
        name="subscriptions"
        options={{
          title: "Subscriptions",
          tabBarIcon: icon("play.square.stack", "play.square.stack.fill"),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: "Library",
          tabBarIcon: icon("books.vertical", "books.vertical.fill"),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: icon("magnifyingglass", "magnifyingglass"),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 10, fontWeight: "500" },
});
