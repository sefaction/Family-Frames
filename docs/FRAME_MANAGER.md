# Frame manager (development)

This increment adds a dashboard for creating, renaming, editing, enabling and disabling frames. The long URL is a bearer capability: treat it as private, copy it directly to the display, and regenerate it if disclosed. Renames, source changes and layout settings do not change the URL. Rotating invalidates the old URL and disables its media requests. Existing demo fit/interval settings are migrated, but the old prototype /frame/alpha-style addresses are replaced with unique URLs.

Synthetic mode works locally without a password and never accepts real provider keys. To test the live connection with an isolated Immich account on a privately controlled computer, set a private `FRAME_ADMIN_PASSWORD` of at least 12 characters in the process environment before starting. Do not expose the app to a LAN or public internet until production access/transport and deployment are reviewed. For a future protected HTTPS reverse proxy, secure cookies require `FRAME_COOKIE_SECURE=true`; do not trust unreviewed proxy configuration.

In the GUI, unlock administration, enter the final Immich server origin and a scoped API key, then **Test & save connection**. The app detects supported API versions (3.2+ within v3, or v4), loads owned/shared albums and named non-hidden people, and stores the validated connection encrypted in its private data directory. The local encryption key and database must both remain private and be included in secure backups; encryption does not substitute for server filesystem permissions. The raw API key is never sent to a frame, re-rendered in the GUI or logged. Connecting a different credential/server clears prior real source selections so they can't accidentally apply to a different library.

Each frame can select albums and people. Albums or people match; the optional all-people rule applies to the selected people. With no selected sources, the screen is neutral. Only timeline images are requested. The display receives a bounded, short-lived list of assigned image URLs; each media request checks the same active frame token and current selection. Provider/downstream errors show a neutral reconnect message rather than broadening the search. The server rejects redirects, including redirects in image responses.

## Implementation boundaries

- This is a second development increment, not a release. Live installation, real Immich version and key permissions, HTTPS configuration, actual Frameo hardware and device recovery remain unverified. Do not enable real media until independent review and exact-head CI complete.
- Tests use a synthetic local HTTP fixture for the v4 contract; v3.2+ support needs isolated verification against the actual installed server. See the [Immich API](https://api.immich.app/endpoints/search/searchAssets), [v3.2 search changes](https://github.com/immich-app/immich/discussions/31408) and [v4 migration notes](https://immich.app/blog/v4-migration).
- Advanced settings (metadata, tags, exclusions, memories, split layouts, remote management, offline cache, exact provider role and deployment verification) are follow-up roadmap work, not claimed complete.

## Change the admin password

In the signed-in dashboard, select **Change password** next to **Sign out**. Save any unsaved frame edits first. Enter your current password, then enter and confirm a different password of 12 to 256 characters. Choose **Update password** and sign in again. Use HTTPS for remote administration. Direct HTTP sends both passwords without transport encryption.

The change signs out all admin browsers. It leaves the display links, frame settings and Immich connection alone. Local demo mode has no password control. A configured password file or environment variable is still required to enable authenticated administration.

The configured password starts the first login. After a change, only the salted scrypt verifier in the private settings database is used for login. The service never writes the new password to the bootstrap file or environment. Changing those inputs alone will no longer reset the password. Keep the bootstrap secret private. See [offline recovery and rollback](UNRAID.md#admin-password-recovery) before restoring a backup or running an older version.
