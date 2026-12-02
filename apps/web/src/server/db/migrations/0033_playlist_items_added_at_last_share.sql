-- A playlist item a shared memo added (0032 gave it that memo's occurred_at)
-- takes the latest share of the video: a video shared again comes up under
-- Recently added. Idempotent: it only ever moves an item forward to a share.
UPDATE playlist_items SET added_at = (
	SELECT max(m.occurred_at) FROM video_memos m
	JOIN playlists p ON p.id = playlist_items.playlist_id
	WHERE m.user_id = p.user_id
		AND m.video_id = playlist_items.video_id
		AND m.source_kind <> 'direct'
)
WHERE EXISTS (
	SELECT 1 FROM video_memos m
	JOIN playlists p ON p.id = playlist_items.playlist_id
	WHERE m.user_id = p.user_id
		AND m.video_id = playlist_items.video_id
		AND m.source_kind <> 'direct'
		AND m.occurred_at = playlist_items.added_at
)
AND added_at < (
	SELECT max(m.occurred_at) FROM video_memos m
	JOIN playlists p ON p.id = playlist_items.playlist_id
	WHERE m.user_id = p.user_id
		AND m.video_id = playlist_items.video_id
		AND m.source_kind <> 'direct'
);
