import { KIDS_APP_UA_TOKEN } from "@web/lib/native-app";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import {
  type ComponentType,
  type Ref,
  useCallback,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import WebView from "react-native-webview";
import type {
  IOSWebViewProps,
  ShouldStartLoadRequest,
} from "react-native-webview/lib/WebViewTypes";
import { ServerSetup } from "@/components/server-setup";
import { isChangeServer } from "@/lib/app-bridge";
import { SERVER_ORIGIN, webUrl } from "@/lib/config";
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
  // "Change server", asked for from the Kids parent settings (behind the PIN).
  const [changing, setChanging] = useState(false);
  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      {changing ? (
        <ServerSetup onCancel={() => setChanging(false)} />
      ) : (
        <KidsWebView onChangeServer={() => setChanging(true)} />
      )}
    </View>
  );
}

function KidsWebView({ onChangeServer }: { onChangeServer: () => void }) {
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
        onMessage={(e) => {
          if (isChangeServer(e.nativeEvent.data)) onChangeServer();
        }}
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: YELLOW },
  web: { flex: 1, backgroundColor: YELLOW },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: YELLOW,
  },
});
