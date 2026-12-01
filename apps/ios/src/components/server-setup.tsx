import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { IS_KIDS, IS_MUSIC } from "@/kids/variant";
import {
  changeServer,
  checkServer,
  normalizeServerUrl,
  SERVER_URL,
} from "@/lib/config";
import { forgetSession } from "@/lib/session";

/** Each app's colours: OwnTube follows the system, Kids is yellow, Music black. */
function useLook() {
  const dark = useColorScheme() === "dark";
  if (IS_KIDS)
    return {
      name: "OwnTube Kids",
      background: "#FFC531",
      text: "#0f172a",
      secondary: "#334155",
      field: "#ffffff",
      button: "#2E5FD8",
    };
  if (IS_MUSIC)
    return {
      name: "OwnTube Music",
      background: "#030303",
      text: "#ffffff",
      secondary: "#aaaaaa",
      field: "#212121",
      button: "#ff0033",
    };
  return {
    name: "OwnTube",
    background: dark ? "#0f0f0f" : "#ffffff",
    text: dark ? "#f1f1f1" : "#0f0f0f",
    secondary: dark ? "#aaaaaa" : "#606060",
    field: dark ? "#272727" : "#f2f2f2",
    button: "#f23662",
  };
}

/**
 * Which OwnTube server this app opens. No server is built into the apps:
 * this is the first screen of a new install (OwnTube, Kids and Music), and
 * where "Change server" leads later (`onCancel` then goes back). Checks that
 * an OwnTube server answers before saving; the app then reloads on it.
 */
export function ServerSetup({ onCancel }: { onCancel?: () => void }) {
  const look = useLook();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const url = normalizeServerUrl(text);
    if (!url)
      return setError("Enter the address you open OwnTube at in a browser.");
    setBusy(true);
    setError(null);
    if (!(await checkServer(url))) {
      setBusy(false);
      return setError(`No OwnTube server answered at ${url}.`);
    }
    await changeServer(url, forgetSession);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.root, { backgroundColor: look.background }]}
    >
      <View style={styles.form}>
        <Text style={[styles.title, { color: look.text }]}>{look.name}</Text>
        <Text style={[styles.subtitle, { color: look.secondary }]}>
          {onCancel
            ? `Now on ${SERVER_URL.replace(/^https?:\/\//, "")}. Another OwnTube server:`
            : "Connect to your OwnTube server: the address you open it at in a browser."}
        </Text>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="owntube.example.org"
          placeholderTextColor={look.secondary}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          style={[
            styles.input,
            { backgroundColor: look.field, color: look.text },
          ]}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable
          onPress={() => void submit()}
          disabled={busy}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: look.button },
            pressed && { opacity: 0.85 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>Connect</Text>
          )}
        </Pressable>
        {onCancel ? (
          <Pressable onPress={onCancel} style={styles.cancel}>
            <Text style={[styles.cancelText, { color: look.secondary }]}>
              Cancel
            </Text>
          </Pressable>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center" },
  form: {
    padding: 32,
    gap: 14,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  title: { fontSize: 34, fontWeight: "900" },
  subtitle: { fontSize: 16, fontWeight: "600" },
  input: {
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 14,
    fontSize: 18,
  },
  error: { color: "#dc2626", fontWeight: "700" },
  button: { borderRadius: 999, paddingVertical: 16, alignItems: "center" },
  buttonText: { color: "white", fontSize: 18, fontWeight: "900" },
  cancel: { alignItems: "center", paddingVertical: 8 },
  cancelText: { fontSize: 16, fontWeight: "700" },
});
