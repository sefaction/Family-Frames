# Smart rotation and photo history

Each enabled frame now lists **History** beside Pairing. Open it from the signed-in dashboard to see the 20 most recent distinct photos, newest first, and tap to enlarge. Timestamps use the server's report time and your browser's local time zone. A photo that no longer matches, or cannot be verified, is unavailable.

Refresh an already-open display once after upgrading so it loads the new player. Older open tabs can keep playing without reporting. Only the player reports a photo after loading and presenting it. Viewing the dashboard, loading metadata or paging through previews does not advance the queue. Reports are best effort, not proof someone was watching. Players sharing a profile share history.

## Rotation

The service ranks the current authorized batch by the last 180 distinct reports per frame. Unseen items come first, then least recently seen. This is bounded repeat prevention, not a full-library guarantee. A short local list handles delayed reports and manual navigation. A single match stays on screen. Empty or failed selections never expand to another source.

The display can only report eligible items for its own link. It cannot read history or issue admin commands. No photo bytes, names or private URLs are stored in history. Admin thumbnails require a fresh, exact asset match against the same source filter. Changing sources, toggling enabled state, replacing the provider for a connected frame or regenerating its URL clears that frame's history. Renaming or changing style preserves it.

## Upgrade and recovery

Back up the stopped app's data directory before upgrading. The service adds a bounded SQLite table with cleanup triggers. An older image ignores the history table. Restore the prior backup for an exact pre-upgrade database. Test recovery on disposable data first. No provider writes are needed.
