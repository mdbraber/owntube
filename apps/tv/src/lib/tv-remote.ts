import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { getToken } from "@/lib/auth-token";
import { baseUrl } from "@/lib/config";
import { trpcClient } from "@/lib/trpc";
import {
  configureBackgroundListener,
  setAppInForeground,
} from "../../modules/tv-remote-listener";

/**
 * The receiving end of "Play on TV" (web: the watch page's button). While the
 * app is in the foreground it polls `tvRemote.poll`, which both tells the
 * server this TV is on and collects any video sent to it. On Android TV a
 * service (modules/tv-remote-listener) takes over while the app is in the
 * background, and opens the app on a video sent to it.
 */
const DEVICE_ID_KEY = "owntube.device-id";
const POLL_MS = 2500;

let deviceIdPromise: Promise<string> | null = null;

/** A random id for this TV, made once and kept (device tokens carry none). */
function deviceId(): Promise<string> {
  deviceIdPromise ??= SecureStore.getItemAsync(DEVICE_ID_KEY).then(
    async (stored) => {
      if (stored) return stored;
      const id = Array.from({ length: 16 }, () =>
        Math.floor(Math.random() * 16).toString(16),
      ).join("");
      await SecureStore.setItemAsync(DEVICE_ID_KEY, id).catch(() => {});
      return id;
    },
  );
  return deviceIdPromise;
}

/** How the TV is listed on the web ("Play on Living room TV"). */
function deviceName(): string {
  const model = (Platform.constants as { Model?: string }).Model;
  return model ? `TV (${model})`.slice(0, 60) : "TV";
}

/** Android emulators poll too, but the web leaves them out of its TV list. */
function isEmulator(): boolean {
  const { Fingerprint = "", Model = "" } = Platform.constants as {
    Fingerprint?: string;
    Model?: string;
  };
  return (
    /generic|emulator|\/sdk_/i.test(Fingerprint) ||
    /AOSP|sdk_|Emulator|SDK built for/i.test(Model)
  );
}

/** The app's own link scheme (owntube, owntube-kids, owntube-music). */
function appScheme(): string {
  const scheme = Constants.expoConfig?.scheme;
  return (Array.isArray(scheme) ? scheme[0] : scheme) ?? "owntube";
}

/** What the background listener was last given, so it's only told changes. */
let lastBackgroundConfig = "";

/** Hands the background listener what it needs, when that changed. */
async function updateBackgroundListener() {
  if (Platform.OS !== "android") return;
  const config = {
    server: baseUrl(),
    token: await getToken(),
    deviceId: await deviceId(),
    name: deviceName(),
    emulator: isEmulator(),
    scheme: appScheme(),
  };
  const key = JSON.stringify(config);
  if (key === lastBackgroundConfig) return;
  lastBackgroundConfig = key;
  configureBackgroundListener(config);
}

export function useTvRemoteReceiver(
  onPlay: (videoId: string, startSeconds?: number) => void,
) {
  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let active = AppState.currentState === "active";

    const tick = async () => {
      if (stopped) return;
      // A new server or sign-in (or a sign-out) reaches the background
      // listener within a tick.
      await updateBackgroundListener().catch(() => {});
      if (active) {
        try {
          const { command } = await trpcClient.tvRemote.poll.query({
            deviceId: await deviceId(),
            name: deviceName(),
            emulator: isEmulator(),
          });
          if (command && !stopped) {
            onPlayRef.current(command.videoId, command.startSeconds);
          }
        } catch {
          // Offline, or a server without Play on TV: try again next tick.
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };

    setAppInForeground(active);
    const sub = AppState.addEventListener("change", (state) => {
      active = state === "active";
      setAppInForeground(active);
    });
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, []);
}
