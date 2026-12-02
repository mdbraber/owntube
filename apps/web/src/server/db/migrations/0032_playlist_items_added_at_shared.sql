-- A playlist item a memo added (memos.add: same second as the memo) was
-- added when it was shared: the memo's occurred_at. Idempotent: an item
-- moved once no longer matches its memo's created_at.
UPDATE playlist_items SET added_at = (
	SELECT min(m.occurred_at) FROM video_memos m
	JOIN playlists p ON p.id = playlist_items.playlist_id
	WHERE m.user_id = p.user_id
		AND m.video_id = playlist_items.video_id
		AND m.created_at = playlist_items.added_at
		AND m.occurred_at < playlist_items.added_at
)
WHERE EXISTS (
	SELECT 1 FROM video_memos m
	JOIN playlists p ON p.id = playlist_items.playlist_id
	WHERE m.user_id = p.user_id
		AND m.video_id = playlist_items.video_id
		AND m.created_at = playlist_items.added_at
		AND m.occurred_at < playlist_items.added_at
);
