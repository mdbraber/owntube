import { Stack } from "expo-router";
import { LibraryList } from "@/screens/library-list";

/**
 * The web app's account destinations (its sidebar and account menu), as a
 * native list. Rows open the web page on this tab's stack.
 */
export default function LibraryScreen() {
  return (
    <>
      {/* No navigation bar on a tab's first screen (YouTube-style): the tab
          bar names it. Its pages still get one, with Back. */}
      <Stack.Screen options={{ title: "Library", headerShown: false }} />
      <LibraryList />
    </>
  );
}
