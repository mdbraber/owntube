ALTER TABLE playlists ADD COLUMN sort_order text DEFAULT 'manual' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS video_titles (
	video_id text PRIMARY KEY NOT NULL,
	title text,
	channel_name text,
	checked_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS playlist_items_playlist_added_idx ON playlist_items (playlist_id, added_at);
