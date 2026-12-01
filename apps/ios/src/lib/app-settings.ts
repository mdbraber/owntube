import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import {
  BUILT_IN_URL,
  changeServer,
  checkServer,
  normalizeServerUrl,
  SERVER_URL,
} from "@/lib/config";
import { forgetSession, getToken } from "@/lib/session";
import { trpc } from "@/lib/trpc";

export type Account = { email: string; autoplayNext: boolean } | null;

/**
 * The app's own settings (Settings screen, both platforms): the server it
 * opens, Autoplay next, and the signed-in account.
 */
export function useAppSettings() {
  const [account, setAccount] = useState<Account | undefined>(undefined);
  const [address, setAddress] = useState("");
  const [checking, setChecking] = useState(false);

  const loadAccount = useCallback(async () => {
    if (!(await getToken())) {
      setAccount(null);
      return;
    }
    try {
      const [me, settings] = await Promise.all([
        trpc.auth.me.query(),
        trpc.settings.get.query(),
      ]);
      setAccount({ email: me.email, autoplayNext: settings.autoplayNext });
    } catch {
      setAccount(null);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const setAutoplayNext = async (on: boolean) => {
    if (!account) return;
    setAccount({ ...account, autoplayNext: on });
    try {
      await trpc.settings.update.mutate({ autoplayNext: on });
    } catch {
      setAccount({ ...account, autoplayNext: !on });
    }
  };

  const connect = async () => {
    const url = normalizeServerUrl(address);
    if (!url) {
      Alert.alert("Not an address", "Enter the address you open in a browser.");
      return;
    }
    if (url === SERVER_URL) return;
    setChecking(true);
    const ok = await checkServer(url);
    setChecking(false);
    if (!ok) {
      Alert.alert(
        "No OwnTube server there",
        `${url} didn't answer as an OwnTube server. Check the address, and that this device can reach it.`,
      );
      return;
    }
    Alert.alert(
      "Switch server?",
      `The app reloads on ${url}. You sign in there separately.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Switch",
          onPress: () => void changeServer(url, forgetSession),
        },
      ],
    );
  };

  return {
    account,
    address,
    setAddress,
    checking,
    connect,
    setAutoplayNext,
    serverUrl: SERVER_URL,
    customServer: SERVER_URL !== BUILT_IN_URL,
    useBuiltInServer: () => void changeServer(null, forgetSession),
    openWeb: (path: string, title: string) =>
      router.push({ pathname: "/library/page", params: { path, title } }),
  };
}
