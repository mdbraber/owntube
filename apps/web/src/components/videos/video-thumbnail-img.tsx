"use client";

import { useState } from "react";
import { useDeArrowThumbnail } from "@/components/videos/dearrow-context";
import {
  applyVideoThumbnailImgError,
  preferHeroVideoThumbnailUrl,
  preferHighResVideoThumbnailUrl,
  preferShortVideoThumbnailUrl,
} from "@/lib/video-thumbnail-url";
import { browserImageUrl } from "@/lib/youtube-image-via-instance";

type VideoThumbnailImgProps = {
  url?: string;
  videoId?: string;
  className: string;
  loading?: "lazy" | "eager";
  alt?: string;
  /** Vertical Shorts cards — prefer OAR stills and portrait fallbacks. */
  variant?: "default" | "short" | "hero";
};

function resolveTieredThumbnailUrl(
  url: string | undefined,
  videoId: string | undefined,
  variant: VideoThumbnailImgProps["variant"],
): string | undefined {
  if (variant === "short") {
    return preferShortVideoThumbnailUrl(
      preferHighResVideoThumbnailUrl(url, videoId),
      videoId,
    );
  }
  if (variant === "hero") {
    return preferHeroVideoThumbnailUrl(url, videoId);
  }
  return preferHighResVideoThumbnailUrl(url, videoId);
}

export function VideoThumbnailImg({
  url,
  videoId,
  className,
  loading = "lazy",
  alt = "",
  variant = "default",
}: VideoThumbnailImgProps) {
  const youtubeSrc = browserImageUrl(
    resolveTieredThumbnailUrl(url, videoId, variant),
  );
  // DeArrow's frame for wide stills; Shorts keep their vertical one. When
  // DeArrow has no frame ready (the route answers 404), YouTube's still.
  const deArrowSrc = useDeArrowThumbnail(
    variant === "short" ? undefined : videoId,
  );
  const [deArrowFailed, setDeArrowFailed] = useState<string | null>(null);
  const useDeArrow = deArrowSrc !== undefined && deArrowFailed !== deArrowSrc;
  const src = useDeArrow ? deArrowSrc : youtubeSrc;
  if (!src) return null;
  return (
    // biome-ignore lint/performance/noImgElement: third-party instance thumbnails
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      data-thumbnail-variant={variant === "short" ? "short" : undefined}
      onError={(e) => {
        if (useDeArrow) setDeArrowFailed(deArrowSrc);
        else applyVideoThumbnailImgError(e.currentTarget);
      }}
    />
  );
}
