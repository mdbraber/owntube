ALTER TABLE playlists ADD COLUMN share_token text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS playlists_share_token_unique ON playlists (share_token);
