CREATE TABLE IF NOT EXISTS music_saved (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE cascade,
  kind text NOT NULL,
  item_id text NOT NULL,
  item_json text NOT NULL,
  saved_at integer NOT NULL,
  PRIMARY KEY (user_id, kind, item_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS music_saved_user_kind_idx ON music_saved (user_id, kind, saved_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS music_plays (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE cascade,
  video_id text NOT NULL,
  item_json text NOT NULL,
  played_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS music_plays_user_idx ON music_plays (user_id, played_at);
