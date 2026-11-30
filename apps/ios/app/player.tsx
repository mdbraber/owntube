import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { openVideo, setPlayerMode } from "@/player/store";

/**
 * `/player?v=<id>&t=<s>`: links from outside the app (and the Resume quick
 * action) open the video in the player, which floats over the tabs (see
 * player/overlay), and this route steps aside at once.
 */
export default function PlayerLink() {
  const { v, t } = useLocalSearchParams<{ v?: string; t?: string }>();
  useEffect(() => {
    if (v) {
      const start = t ? Number(t) : undefined;
      openVideo({
        videoId: v,
        startSeconds: start && start > 0 ? start : undefined,
      });
    } else {
      setPlayerMode("expanded");
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [v, t]);
  return null;
}
