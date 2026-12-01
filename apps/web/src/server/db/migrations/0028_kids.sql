CREATE TABLE IF NOT EXISTS kids_settings (
  user_id integer PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE cascade,
  pin_hash text,
  age text NOT NULL DEFAULT 'younger',
  search_enabled integer NOT NULL DEFAULT 1,
  blocked_channels text NOT NULL DEFAULT '[]',
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS kids_videos (
  video_id text PRIMARY KEY NOT NULL,
  channel_id text,
  seen_at integer NOT NULL
);
