import { KIDS_APP_UA_TOKEN } from "@web/lib/native-app";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import {
  type ComponentType,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import WebView from "react-native-webview";
import type {
  IOSWebViewProps,
  ShouldStartLoadRequest,
} from "react-native-webview/lib/WebViewTypes";
import {
  BUILT_IN_URL,
  changeServer,
  checkServer,
  normalizeServerUrl,
  SERVER_ORIGIN,
  SERVER_URL,
  webUrl,
} from "@/lib/config";
import { forgetSession } from "@/lib/session";
import { useWebViewBack } from "@/lib/web-back";

/** iOS props only (see components/web-screen.tsx). */
const IOSWebView = WebView as unknown as ComponentType<
  IOSWebViewProps & { ref?: Ref<WebView> }
>;

const USER_AGENT = `${KIDS_APP_UA_TOKEN}${Constants.expoConfig?.version ?? "0"}`;
const YELLOW = "#FFC531";

/** Pages a Kids app may show: the Kids pages, and signing in to set it up. */
function allowedPath(pathname: string): boolean {
  return (
    pathname === "/kids" ||
    pathname.startsWith("/kids/") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/api/auth/")
  );
}

/**
 * OwnTube Kids for iPhone and iPad: the web app's Kids pages, full screen,
 * and nothing else. Links anywhere else (the rest of OwnTube, other sites)
 * don't open. A parent signs in here once, sets a PIN and starts Kids mode,
 * which locks this app's session on the server (see apps/web
 * server/kids/lock.ts). Videos play in the page's own player.
 */
export function KidsRoot() {
  // A build left on its default (localhost) asks for the server, unless one
  // answers there (a development build on the simulator).
  const unset =
    SERVER_URL === BUILT_IN_URL && /localhost|127\.0\.0\.1/.test(SERVER_URL);
  const [needsServer, setNeedsServer] = useState<boolean | null>(
    unset ? null : false,
  );
  useEffect(() => {
    if (needsServer === null)
      void checkServer(SERVER_URL).then((ok) => setNeedsServer(!ok));
  }, [needsServer]);
  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      {needsServer === null ? (
        <ActivityIndicator style={styles.web} size="large" color="#2E5FD8" />
      ) : needsServer ? (
        <ServerForm />
      ) : (
        <KidsWebView />
      )}
    </View>
  );
}

function KidsWebView() {
  const ref = useRef<WebView | null>(null);
  const [loading, setLoading] = useState(true);
  const onNavigationStateChange = useWebViewBack(ref);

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
      // Anything else of OwnTube: back to the Kids home screen.
      ref.current?.injectJavaScript('window.location.replace("/kids");true;');
      return false;
    },
    [],
  );

  return (
    <>
      <IOSWebView
        ref={ref}
        source={{ uri: webUrl("/kids") }}
        style={styles.web}
        applicationNameForUserAgent={USER_AGENT}
        contentInsetAdjustmentBehavior="never"
        allowsInlineMediaPlayback
        allowsAirPlayForMediaPlayback
        allowsPictureInPictureMediaPlayback={false}
        mediaPlaybackRequiresUserAction={false}
        allowsBackForwardNavigationGestures
        allowsLinkPreview={false}
        bounces={false}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onLoadEnd={() => setLoading(false)}
        onNavigationStateChange={onNavigationStateChange}
        onContentProcessDidTerminate={() => ref.current?.reload()}
      />
      {loading ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#2E5FD8" />
        </View>
      ) : null}
    </>
  );
}

/** First launch of a build without a server: ask for it (a parent's job). */
function ServerForm() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const url = normalizeServerUrl(text);
    if (!url) return setError("That doesn't look like an address.");
    setBusy(true);
    setError(null);
    if (!(await checkServer(url))) {
      setBusy(false);
      return setError("No OwnTube server answers there.");
    }
    await changeServer(url, forgetSession);
  };

  return (
    <View style={styles.form}>
      <Text style={styles.title}>OwnTube Kids</Text>
      <Text style={styles.subtitle}>
        Parents: the address of your OwnTube server.
      </Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="owntube.example.org"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={submit}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        onPress={submit}
        disabled={busy}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
      >
        {busy ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Connect</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: YELLOW },
  web: { flex: 1, backgroundColor: YELLOW },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: YELLOW,
  },
  form: { flex: 1, justifyContent: "center", padding: 32, gap: 14 },
  title: { fontSize: 34, fontWeight: "900", color: "#0f172a" },
  subtitle: { fontSize: 16, fontWeight: "600", color: "#334155" },
  input: {
    backgroundColor: "white",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 14,
    fontSize: 18,
  },
  error: { color: "#dc2626", fontWeight: "700" },
  button: {
    backgroundColor: "#2E5FD8",
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
  },
  buttonText: { color: "white", fontSize: 18, fontWeight: "900" },
});
