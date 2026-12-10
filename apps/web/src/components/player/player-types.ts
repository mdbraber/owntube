import type { CaptionModel } from "@/components/player/player-captions";
import type { CaptionTrack } from "@/components/player/player-payload";
import type {
  AudioModel,
  QualityModel,
} from "@/components/player/player-quality";
import type { ScrubPreviewConfig } from "@/hooks/use-scrub-frame-preview";
import type { CastButtonState } from "@/lib/remote-playback";
import type { SponsorBlockSegment } from "@/lib/sponsorblock";
import type { SponsorBlockPrefs } from "@/lib/sponsorblock-prefs";
import type { VideoChapter } from "@/lib/video-chapters";
import type { VideoHeatmap } from "@/server/catalog/types";

export type SponsorBlockChromeProps = {
  videoId: string;
  sponsorSegments: SponsorBlockSegment[];
  sponsorBlockPrefs: SponsorBlockPrefs;
};

export type PlayerAdapter = {
  paused: boolean;
  waiting: boolean;
  canPlay: boolean;
  duration: number;
  currentTime: number;
  bufferedEnd: number;
  volume: number;
  muted: boolean;
  /**
   * Muted only because the browser refused unmuted autoplay (see
   * lib/autoplay-muted.ts); the player offers to unmute.
   */
  autoplayMuted: boolean;
  playbackRate: number;
  play(): void;
  pause(): void;
  togglePaused(): void;
  seek(t: number): void;
  seekPreview(t: number): void;
  setVolume(v: number): void;
  toggleMuted(): void;
  setPlaybackRate(r: number): void;
  canPictureInPicture: boolean;
  pictureInPicture: boolean;
  togglePictureInPicture(): void;
  /** AirPlay / Cast button: hidden, offered, or shown disabled with a reason. */
  castButton: CastButtonState;
  /** Playing on a receiver right now. */
  castActive: boolean;
  /** While casting, the sound still comes from this device (see adapter). */
  castAudioStaysLocal: boolean;
  /** The TV couldn't play this video (the cast source failed to load). */
  castError: boolean;
  /** Opens the device picker; call synchronously from the click. */
  showCastPicker(): void;
};

export type ChromeProps = SponsorBlockChromeProps & {
  adapter: PlayerAdapter;
  shellRef: React.RefObject<HTMLDivElement | null>;
  title: string;
  chapters: VideoChapter[];
  /** YouTube's "Most replayed" graph, drawn over the seek bar (VOD only). */
  heatmap?: VideoHeatmap;
  quality: QualityModel;
  audio: AudioModel;
  captions: CaptionModel;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  cinemaMode: boolean;
  onExitCinema: () => void;
  onToggleCinema: () => void;
  scrubPreview?: ScrubPreviewConfig | null;
  centerHint?: { kind: "play" | "pause"; tick: number } | null;
  nextUp?: { href: string; title: string } | null;
  queue?: { href: string; title: string }[];
  autoplayNext: boolean;
  onToggleAutoplayNext: () => void;
  onPlayNext: () => void;
  miniMode?: boolean;
  shortsMode?: boolean;
  miniStartPaused?: boolean;
  isLive?: boolean;
  /**
   * The on-screen element casts itself (live streams, native HLS on iPhone
   * and iPad), so no separate cast element is needed.
   */
  castsItself?: boolean;
  /** The signed HLS playlist a receiver plays when this video is cast. */
  castSrc?: string;
};

export type HlsBlockProps = SponsorBlockChromeProps & {
  src: string;
  title: string;
  poster?: string;
  reactKey: string;
  captions?: CaptionTrack[];
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  chapters: VideoChapter[];
  startAtSeconds?: number;
  cinemaMode: boolean;
  onExitCinema: () => void;
  onToggleCinema: () => void;
  scrubPreview?: ScrubPreviewConfig | null;
  onPlaybackError?: () => void;
  onEnded?: () => void;
  nextUp?: { href: string; title: string } | null;
  queue?: { href: string; title: string }[];
  autoplayNext: boolean;
  onToggleAutoplayNext: () => void;
  onPlayNext: () => void;
  miniMode?: boolean;
  shortsMode?: boolean;
  miniStartPaused?: boolean;
  /** Autoplay on the full watch page (user setting). */
  autoplay?: boolean;
  restoredVolume?: number;
  restoredMuted?: boolean;
  onVideoIntrinsics?: (width: number, height: number) => void;
  isLive?: boolean;
};
