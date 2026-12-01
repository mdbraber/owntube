import { Stack } from "expo-router";
import { SettingsForm } from "@/screens/settings-form";

/**
 * The app's own settings, natively: the server it opens, the playback
 * settings the native player uses, and the signed-in account. Everything else
 * stays on the web settings page ("All settings"), shared with the browser
 * and the TV.
 */
export default function SettingsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Settings" }} />
      <SettingsForm />
    </>
  );
}
