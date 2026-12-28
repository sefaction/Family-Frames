# Unraid installation

## Data and disposable images

Use the published image, not a Git checkout or a permanent build context. The container runs non-root (default Unraid nobody/users IDs 99:100), drops capabilities, and has a read-only root filesystem. Its only persistent mount is `/mnt/user/appdata/family-frames:/app/data`. This directory holds the SQLite database, provider encryption key, connection/settings and private admin-password file. Never place it in a public Git checkout. Back up this directory and the private Compose environment; the image can be discarded and replaced.

Prepare the directory only if it does not exist; never chmod or chown unrelated appdata. Example on the Unraid terminal:

```sh
install -d -m 0700 -o 99 -g 100 /mnt/user/appdata/family-frames
```

Create a private password file with a strong password (the example uses a random value, generated locally, not printed into logs or Git):

```sh
umask 077
test -e /mnt/user/appdata/family-frames/admin-password || (openssl rand -hex 24 > /mnt/user/appdata/family-frames/admin-password && chown 99:100 /mnt/user/appdata/family-frames/admin-password)
```

Use `deploy/unraid-compose.yaml` in Compose Manager. Keep host-specific values in the private stack environment. The default bind is loopback; use a protected HTTPS reverse proxy preserving the admin Host and set `FRAME_ADMIN_ORIGIN` to its final HTTPS origin. For a separately reachable LAN display, set `FRAME_DISPLAY_ORIGIN` to that LAN URL and bind only the required LAN address. The display origin is not an admin origin. A direct LAN HTTP admin origin requires explicit `FRAME_ALLOW_INSECURE_LAN_ADMIN=true` and a private IPv4 address; credentials and photos are unencrypted on that network, so never forward it to the internet. HTTPS is preferred. Do not disable browser certificate verification.

## Updates and recovery

Main publishes `ghcr.io/sefaction/family-frames:main` and an immutable commit-SHA tag only after tests and container verification. For normal updates: stop this stack, pull, start; no volume deletion or fresh appdata. Inspect the installed image revision and health plus one known frame/profile after upgrade. Record the prior immutable tag for rollback. Schema changes require a compatible data backup and verified restore, not just an older image. Do not modify existing Immich, ImmichFrame or other containers.

Before entering real Immich credentials, confirm installed server version, transport/authentication, supported API permissions, test a scoped read-only key, select a harmless existing album/person, and check frame access isolation. The password and key must never be committed or pasted into a GitHub issue.

## Admin password recovery

Use [Change password](FRAME_MANAGER.md#change-the-admin-password) for normal changes. The service stores a verifier in the existing SQLite database. Keep the configured bootstrap password, the database and the encryption key private. Run a single service instance per data directory.

For a forgotten password, the server owner can restore bootstrap login offline.

1. Stop the service. Back up the complete private app data directory and configuration.
2. Set a fresh private bootstrap password of at least 12 characters in the configured password file (or environment where applicable). Keep its permissions restricted to the service account and owner.
3. With the app stopped, open the existing `profiles.sqlite` in the data directory using a trusted local SQLite client. Run only the following statement and close the database.

   ```sql
   DELETE FROM frame_schema WHERE key='admin_verifier';
   ```

4. Start the service. Sign in with the new bootstrap password, then use **Change password** to set your normal password. Check that the original frames and sources remain available.

A restored backup uses the password in effect at backup time. Images predating this feature ignore the verifier and will accept the bootstrap password again. Before downgrading, stop the app and replace the bootstrap secret with a new private value. When upgrading again, a retained verifier takes precedence. If necessary, use the offline recovery steps above.
