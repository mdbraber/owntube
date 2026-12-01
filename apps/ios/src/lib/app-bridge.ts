import { APP_CHANGE_SERVER } from "@web/lib/native-app";

/** The page asked for the app's "Change server" (Kids and Music apps). */
export function isChangeServer(data: string): boolean {
  try {
    return (JSON.parse(data) as { type?: string }).type === APP_CHANGE_SERVER;
  } catch {
    return false;
  }
}
