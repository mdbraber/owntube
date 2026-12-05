import { requireOptionalNativeModule } from "expo-modules-core";

type TvRemoteListenerNative = {
  configure(
    server: string,
    token: string | null,
    deviceId: string,
    name: string,
    emulator: boolean,
    scheme: string,
  ): boolean;
  setForeground(foreground: boolean): void;
  canOpenFromBackground(): boolean;
};

// Android TV only; elsewhere (tvOS) Play on TV works while the app is open.
const native =
  requireOptionalNativeModule<TvRemoteListenerNative>("TvRemoteListener");

/** Starts (or, without a token, stops) listening in the background. */
export function configureBackgroundListener(config: {
  server: string;
  token: string | null;
  deviceId: string;
  name: string;
  emulator: boolean;
  scheme: string;
}): void {
  native?.configure(
    config.server,
    config.token,
    config.deviceId,
    config.name,
    config.emulator,
    config.scheme,
  );
}

/** While the app is in front it polls itself; the service waits. */
export function setAppInForeground(foreground: boolean): void {
  native?.setForeground(foreground);
}
