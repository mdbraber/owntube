import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Shell } from "@/components/Shell";
import { KidsApp } from "@/kids/KidsApp";
import {
  clearAllProfiles,
  clearToken,
  getToken,
  labelActiveProfile,
  listProfiles,
  onSessionExpired,
} from "@/lib/auth-token";
import { loadServerUrl } from "@/lib/config";
import { persister, queryClient } from "@/lib/query-client";
import { trpcClient } from "@/lib/trpc";
import { TrpcProvider } from "@/lib/trpc-react";
import { createStyles } from "@/lib/ui-scale";
import { IS_KIDS, IS_MUSIC } from "@/lib/variant";
import { WatchProgressProvider } from "@/lib/watch-progress";
import { MusicTvApp } from "@/music/MusicTvApp";
import { LoginScreen } from "@/screens/LoginScreen";
import { ProfilesScreen } from "@/screens/ProfilesScreen";
import { ServerScreen } from "@/screens/ServerScreen";
import { colors } from "@/theme";

/**
 * "server": choosing (or changing) the OwnTube server, before sign-in.
 * "profiles": Who's watching, when the TV holds more than one account.
 */
type AuthState = "checking" | "server" | "profiles" | "signedOut" | "signedIn";

/** Nothing of one account (or server) may show under the next. */
async function dropCache(): Promise<void> {
  queryClient.clear();
  await persister.removeClient();
}

/** Once a profile signs out: pick another if the TV has one, else sign in. */
async function nextAfterLeaving(): Promise<AuthState> {
  const rest = await listProfiles();
  return rest.length > 0 ? "profiles" : "signedOut";
}

/** OwnTube Kids and Music (`APP_VARIANT`) are different apps on the same code. */
export default function App() {
  return IS_KIDS ? <KidsApp /> : <OwnTubeApp />;
}

function OwnTubeApp() {
  const [auth, setAuth] = useState<AuthState>("checking");
  // Who's watching opened from a signed-in session covers the shell rather
  // than replacing it, so Back returns to the very screen and card it was
  // opened from. At start, or once a profile has left, it is the "profiles"
  // state instead, with nothing to go back to.
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Bumped when another account is chosen: its shell starts fresh. */
  const [shellKey, setShellKey] = useState(0);

  useEffect(() => {
    Promise.all([loadServerUrl(), getToken(), listProfiles()]).then(
      ([server, token, profiles]) => {
        // No server is built in: without a chosen one, choose it first. (A TV
        // signed in before the setting existed keeps its sign-in, below.)
        setAuth(
          !server
            ? "server"
            : profiles.length > 1
              ? "profiles"
              : token
                ? "signedIn"
                : "signedOut",
        );
      },
    );
  }, []);

  // Name the active profile after its account, once signed in.
  useEffect(() => {
    if (auth !== "signedIn") return;
    trpcClient.auth.me
      .query()
      .then((me) => labelActiveProfile(me.email))
      .catch(() => {});
  }, [auth]);

  /** Where to go once the active profile is gone. */
  const afterLeaving = () => nextAfterLeaving().then((next) => setAuth(next));

  useEffect(
    () =>
      onSessionExpired(() => {
        void dropCache();
        void nextAfterLeaving().then((next) => setAuth(next));
      }),
    [],
  );

  /** Signs this profile out; any others stay on the TV. */
  const signOut = () => {
    clearToken()
      .then(dropCache)
      .finally(() => void afterLeaving());
  };

  // The cache goes once another account is chosen (see ProfilesScreen), not
  // on the way in: backing out keeps the current profile and what it loaded.
  const switchProfile = () => setPickerOpen(true);

  /** Another server's accounts don't apply: every profile goes. */
  const changeServer = () => {
    clearAllProfiles()
      .then(dropCache)
      .finally(() => setAuth("server"));
  };

  return (
    <TrpcProvider>
      {/* Not SafeAreaView: on tvOS it insets everything by the overscan margins,
          and the screens already keep their content clear of the edges. */}
      <View style={styles.root}>
        <StatusBar hidden />
        {auth === "checking" ? (
          <ActivityIndicator
            style={styles.centered}
            size="large"
            color={colors.brand}
          />
        ) : auth === "signedIn" ? (
          <WatchProgressProvider key={shellKey}>
            {IS_MUSIC ? (
              // OwnTube Music: the same sign-in and profiles, its own screens.
              <MusicTvApp
                onSignOut={signOut}
                onSwitchProfile={switchProfile}
                onChangeServer={changeServer}
              />
            ) : (
              <Shell
                onSignOut={signOut}
                onChangeServer={changeServer}
                onSwitchProfile={switchProfile}
                suspended={pickerOpen}
              />
            )}
            {pickerOpen ? (
              <View style={StyleSheet.absoluteFill}>
                <ProfilesScreen
                  onChosen={(changed) => {
                    setPickerOpen(false);
                    if (changed) {
                      void dropCache();
                      setShellKey((k) => k + 1);
                    }
                  }}
                  onAdd={() => {
                    setPickerOpen(false);
                    void dropCache();
                    setAuth("signedOut");
                  }}
                  onBack={() => setPickerOpen(false)}
                />
              </View>
            ) : null}
          </WatchProgressProvider>
        ) : auth === "profiles" ? (
          <ProfilesScreen
            onChosen={(changed) => {
              if (changed) void dropCache();
              setAuth("signedIn");
            }}
            onAdd={() => {
              void dropCache();
              setAuth("signedOut");
            }}
          />
        ) : auth === "server" ? (
          <ServerScreen
            onDone={() =>
              // Signed in already (an install from before the setting): carry on.
              void Promise.all([getToken(), listProfiles()]).then(
                ([token, profiles]) =>
                  setAuth(
                    profiles.length > 1
                      ? "profiles"
                      : token
                        ? "signedIn"
                        : "signedOut",
                  ),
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

const styles = createStyles({
  root: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1 },
});
