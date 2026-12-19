import type { Segment } from "./sidx.ts";
import { hlsQuoted } from "./text.ts";
import type {
  AudioTrack,
  CaptionTrack,
  Presentation,
  PresentationUrls,
  VideoTrack,
} from "./tracks.ts";

/**
 * HLS over the same byte-range files: a master playlist of video variants
 * with audio and subtitle renditions, and one media playlist per track built
 * from its sidx. Only MP4 tracks are offered (Apple players do not take WebM).
 */
export function buildMasterPlaylist(
  presentation: Presentation,
  urls: PresentationUrls,
): string {
  const video = presentation.video.filter((t) => t.mimeType === "video/mp4");
  const audio = presentation.audio.filter((t) => t.mimeType === "audio/mp4");
  if (video.length === 0 || audio.length === 0)
    throw new Error("no MP4 video or audio tracks");
  const renditions = bestPerLanguage(audio);
  const defaultAudio =
    renditions.find((t) => t.isOriginal) ?? (renditions[0] as AudioTrack);
  const lines = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-INDEPENDENT-SEGMENTS"];
  for (const track of renditions) {
    // AUTOSELECT only on the original: Apple players let an AUTOSELECT
    // rendition in the system language beat DEFAULT, which started Dutch
    // videos on the English dub for English-language iPhones.
    const flag = track === defaultAudio ? "YES" : "NO";
    const language = track.language
      ? `,LANGUAGE=${hlsQuoted(track.language)}`
      : "";
    // The original's label ends in "(Original)" — what the native player's
    // audio menu shows, and what the web's native-HLS start-track fix matches
    // (Apple players still start on a system-language dub despite DEFAULT).
    const name =
      track === defaultAudio
        ? originalRenditionLabel(track.label)
        : track.label;
    lines.push(
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME=${hlsQuoted(name)}${language},DEFAULT=${flag},AUTOSELECT=${flag},CHANNELS="${track.channels}",URI=${hlsQuoted(urls.mediaPlaylist(track))}`,
    );
  }
  for (const caption of presentation.captions) {
    lines.push(
      `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME=${hlsQuoted(caption.label)},LANGUAGE=${hlsQuoted(caption.language)},DEFAULT=NO,AUTOSELECT=NO,URI=${hlsQuoted(urls.subtitlePlaylist(caption))}`,
    );
  }
  const subtitles = presentation.captions.length > 0 ? ',SUBTITLES="subs"' : "";
  for (const track of [...video].sort((a, b) => b.bitrate - a.bitrate)) {
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${track.bitrate + defaultAudio.bitrate},RESOLUTION=${track.width}x${track.height},FRAME-RATE=${track.fps.toFixed(3)},CODECS="${track.codecs},${defaultAudio.codecs}",AUDIO="audio"${subtitles}`,
      urls.mediaPlaylist(track),
    );
  }
  return `${lines.join("\n")}\n`;
}

/** From this length on, a media playlist merges neighbouring segments. */
export const MERGE_FROM_SEC = 3 * 60 * 60;
/** Longest merged segment: four ~5 s video or two ~10 s audio fragments. */
const MERGED_MAX_SEC = 24;

/**
 * A long video's sidx holds thousands of ~5 s fragments (6,385 for an 8-hour
 * audiobook), and an HLS player has to fetch and read every entry before it
 * starts. From {@link MERGE_FROM_SEC} on, neighbouring fragments become one
 * byte range of at most {@link MERGED_MAX_SEC} (each still starts on a
 * fragment, so on a keyframe); a seek then loads from the merged segment's
 * start. Shorter videos keep one entry per fragment.
 */
export function mergeSegments(segments: readonly Segment[]): Segment[] {
  const total = segments.reduce((sum, s) => sum + s.durationSec, 0);
  if (total < MERGE_FROM_SEC) return [...segments];
  const merged: Segment[] = [];
  let current: Segment | undefined;
  for (const s of segments) {
    if (
      current &&
      current.range.end + 1 === s.range.start &&
      current.durationSec + s.durationSec <= MERGED_MAX_SEC
    ) {
      current = {
        range: { start: current.range.start, end: s.range.end },
        durationSec: current.durationSec + s.durationSec,
      };
      merged[merged.length - 1] = current;
    } else {
      current = { range: { ...s.range }, durationSec: s.durationSec };
      merged.push(current);
    }
  }
  return merged;
}

/** A track's media playlist: its init section and one byte range per sidx segment (merged for long videos). */
export function buildMediaPlaylist(
  track: VideoTrack | AudioTrack,
  segments: readonly Segment[],
  urls: PresentationUrls,
): string {
  segments = mergeSegments(segments);
  const uri = hlsQuoted(urls.media(track));
  const target = Math.ceil(Math.max(...segments.map((s) => s.durationSec), 1));
  const lines = [
    "#EXTM3U",
    "#EXT-X-VERSION:7",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    "#EXT-X-INDEPENDENT-SEGMENTS",
    `#EXT-X-TARGETDURATION:${target}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    `#EXT-X-MAP:URI=${uri},BYTERANGE="${track.init.end - track.init.start + 1}@${track.init.start}"`,
  ];
  for (const s of segments) {
    lines.push(
      `#EXTINF:${s.durationSec.toFixed(6)},`,
      `#EXT-X-BYTERANGE:${s.range.end - s.range.start + 1}@${s.range.start}`,
      urls.media(track),
    );
  }
  lines.push("#EXT-X-ENDLIST");
  return `${lines.join("\n")}\n`;
}

/** A subtitle rendition is one WebVTT file covering the whole video. */
export function buildSubtitlePlaylist(
  caption: CaptionTrack,
  durationSec: number,
  urls: PresentationUrls,
): string {
  return [
    "#EXTM3U",
    "#EXT-X-VERSION:7",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    `#EXT-X-TARGETDURATION:${Math.ceil(durationSec)}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    `#EXTINF:${durationSec.toFixed(3)},`,
    urls.caption(caption),
    "#EXT-X-ENDLIST",
    "",
  ].join("\n");
}

/** One audio rendition per language: its highest-bitrate MP4 track. */
function bestPerLanguage(audio: readonly AudioTrack[]): AudioTrack[] {
  const best = new Map<string, AudioTrack>();
  for (const t of audio) {
    const key = t.language ?? "und";
    const current = best.get(key);
    if (!current || t.bitrate > current.bitrate) best.set(key, t);
  }
  return [...best.values()].sort(
    (a, b) => Number(b.isOriginal) - Number(a.isOriginal),
  );
}

/**
 * The original rendition's label, ending in "(Original)".
 *
 * YouTube's own `displayName` says it as a word ("German original"), which
 * native players show verbatim and the web's native-HLS start-track fix —
 * matching `(original)` in parens at the end — would never find. Fold the
 * word into the suffix; a label without it just gains the suffix.
 */
function originalRenditionLabel(label: string): string {
  const stripped = label.replace(/\s*\boriginal\b\s*/i, " ").trim();
  return `${stripped || label} (Original)`;
}
