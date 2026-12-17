import type { UnifiedVideo } from "@web/server/catalog/types";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Text,
  TVEventControl,
  View,
} from "react-native";
import { UpdateNotice } from "@/components/UpdateNotice";
import {
  KidsChannelScreen,
  KidsHomeScreen,
  type KidsNav,
  KidsSearchScreen,
} from "@/kids/KidsBrowse";
import { KidsPinPad } from "@/kids/KidsPinPad";
import { KidsWatchScreen } from "@/kids/KidsWatchScreen";
import { KidsPill, kidsColors } from "@/kids/kids-ui";
import {
  clearAllProfiles,
  clearToken,
  getToken,
  onSessionExpired,
} from "@/lib/auth-token";
import { loadServerUrl } from "@/lib/config";
import { persister, queryClient } from "@/lib/query-client";
import { trpcClient } from "@/lib/trpc";
import { TrpcProvider } from "@/lib/trpc-react";
import { createStyles } from "@/lib/ui-scale";
import { LoginScreen } from "@/screens/LoginScreen";
import { ServerScreen } from "@/screens/ServerScreen";

type AuthState = "checking" | "server" | "signedOut" | "signedIn";

type Route =
  | { kind: "home" }
  | { kind: "channel"; channelId: string }
  | { kind: "search" }
  | { kind: "watch"; videoId: string };

async function dropCache(): Promise<void> {
  queryClient.clear();
  await persister.removeClient();
}

/**
 * OwnTube Kids on the TV (`APP_VARIANT=kids`): sign-in pairs it as a Kids
 * device, whose token the server answers as a session locked in Kids mode,
 * and the screens are the Kids ones only: home, channels, search, the player.
 * The parents' lock (PIN) signs out or changes the server.
 */
export function KidsApp() {
  const [auth, setAuth] = useState<AuthState>("checking");

  useEffect(() => {
    Promise.all([loadServerUrl(), getToken()]).then(([server, token]) =>
      setAuth(!server ? "server" : token ? "signedIn" : "signedOut"),
    );
  }, []);

  useEffect(
    () =>
      onSessionExpired(() => {
        void dropCache();
        setAuth("signedOut");
      }),
    [],
  );

  return (
    <TrpcProvider>
      <View style={styles.root}>
        <StatusBar hidden />
        {auth === "checking" ? (
          <ActivityIndicator
            style={styles.centered}
            size="large"
            color={kidsColors.blue}
          />
        ) : auth === "signedIn" ? (
          <KidsShell
            onSignOut={() =>
              clearToken()
                .then(dropCache)
                .finally(() => setAuth("signedOut"))
            }
            onChangeServer={() =>
              clearAllProfiles()
                .then(dropCache)
                .finally(() => setAuth("server"))
            }
          />
        ) : auth === "server" ? (
          <ServerScreen
            onDone={() =>
              void getToken().then((token) =>
                setAuth(token ? "signedIn" : "signedOut"),
              )
            }
          />
        ) : (
          <LoginScreen
            onLoggedIn={() => setAuth("signedIn")}
            onChangeServer={() => setAuth("server")}
          />
        )}
      </View>
    </TrpcProvider>
  );
}

function KidsShell({
  onSignOut,
  onChangeServer,
}: {
  onSignOut: () => void;
  onChangeServer: () => void;
}) {
  const [stack, setStack] = useState<Route[]>([{ kind: "home" }]);
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [parents, setParents] = useState<"closed" | "pin" | "menu">("closed");
  const top = stack[stack.length - 1] as Route;

  const push = useCallback(
    (route: Route) => setStack((s) => [...s, route]),
    [],
  );
  const back = useCallback(
    () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    [],
  );

  const nav = useMemo<KidsNav>(
    () => ({
      openVideo: (video: UnifiedVideo) =>
        push({ kind: "watch", videoId: video.videoId }),
      openChannel: (channelId: string) => push({ kind: "channel", channelId }),
      openSearch: () => push({ kind: "search" }),
      openParents: () => setParents("pin"),
      back,
    }),
    [push, back],
  );

  // Back walks the stack; at home it leaves the app (tvOS: the Menu key goes
  // to the system only when nothing is left to go back to).
  const state = useRef({ depth: stack.length, parents });
  state.current = { depth: stack.length, parents };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (state.current.parents !== "closed") {
        setParents("closed");
        return true;
      }
      if (state.current.depth > 1) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [back]);
  const canGoBack = stack.length > 1 || parents !== "closed";
  useEffect(() => {
    if (canGoBack) TVEventControl.enableTVMenuKey();
    else TVEventControl.disableTVMenuKey();
  }, [canGoBack]);

  const checkPin = useCallback(async (pin: string) => {
    try {
      await trpcClient.kids.verifyPin.mutate({ pin });
    } catch (e) {
      return e instanceof Error ? e.message : "Wrong PIN.";
    }
    setParents("menu");
    return null;
  }, []);

  return (
    <View style={styles.root}>
      {top.kind === "home" ? (
        <KidsHomeScreen
          nav={nav}
          category={category}
          onCategory={setCategory}
        />
      ) : top.kind === "channel" ? (
        <KidsChannelScreen
          key={top.channelId}
          nav={nav}
          channelId={top.channelId}
        />
      ) : top.kind === "search" ? (
        <KidsSearchScreen nav={nav} />
      ) : (
        <KidsWatchScreen
          key={top.videoId}
          videoId={top.videoId}
          onBack={back}
          // The next video replaces this one: Back still goes where it came from.
          onPlay={(video) =>
            setStack((s) => [
              ...s.slice(0, -1),
              { kind: "watch", videoId: video.videoId },
            ])
          }
        />
      )}
      {parents === "pin" ? (
        <KidsPinPad
          title="Parents only"
          subtitle="Enter your PIN (set in Kids parent settings on the web)."
          onSubmit={checkPin}
          onClose={() => setParents("closed")}
        />
      ) : parents === "menu" ? (
        <View style={styles.menuBackdrop}>
          <View style={styles.menu}>
            <Text style={styles.menuTitle}>Parents</Text>
            <Text style={styles.menuDetail}>
              Age level, search and blocked channels are in Kids parent settings
              on the web (/kids/parent).
            </Text>
            <KidsPill
              hasTVPreferredFocus
              label="Close"
              primary
              onPress={() => setParents("closed")}
            />
            <KidsPill label="Sign out" onPress={onSignOut} />
            <KidsPill label="Change server" onPress={onChangeServer} />
            {/* Behind the PIN: installing an update is for the parents. */}
            <UpdateNotice />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: kidsColors.cream },
  centered: { flex: 1 },
  menuBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  menu: {
    backgroundColor: kidsColors.white,
    borderRadius: 40,
    padding: 40,
    gap: 18,
    width: 560,
  },
  menuTitle: { color: kidsColors.ink, fontSize: 34, fontWeight: "900" },
  menuDetail: { color: kidsColors.sub, fontSize: 19, fontWeight: "700" },
});
