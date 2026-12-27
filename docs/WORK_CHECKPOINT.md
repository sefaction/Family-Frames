# Work checkpoint

## Current foundation

- Issue #1 / draft PR #2: synthetic settings dashboard and lightweight player, with a public-repository privacy boundary.
- Public repository confirmed. Initial local Node tests and Chrome admin/display checks passed; the desktop checkout is linked to the foundation branch. The preview contains only generated geometric shapes.
- Verify the current PR head in hosted CI, including the Docker image, and obtain an independent review before any merge. Keep profiles and media synthetic until authentication and asset authorization are implemented.
- Next: record the exact Frameo model, Android/WebView version, and local-page rotation and reboot/reconnect acceptance; design the read-only Immich adapter against the installed version without accessing private photos or adding provider keys to Git.

Production deployment and actual device compatibility have not been verified. Record durable decisions here and keep detailed evidence in the related PRs.
## Frame manager increment

- Issue #3 and roadmap #4: unique revocable frame addresses, independent setup, source selection, and a GUI connection to Immich. Build on the foundation branch until #2 is approved and merged.
- Local automated checks pass for legacy settings migration, create/edit/disable, URL rotation, cross-frame media isolation, authenticated connection, synthetic v4 API fixture, no-match behavior, redirect rejection and persistence. Hosted exact-head verification and independent review pending. Real Immich version, permissions and hardware acceptance remain unverified.
- Delivery remains loopback-only by default; no real credentials or family photos used. Next safe step: browser acceptance with synthetic profiles and review authentication/transport before any live connection.

## Unraid delivery preparation

- Approved task-specific scope: merge reviewed PRs and prepare an isolated Compose deployment. Keep all persistent data in `/mnt/user/appdata/family-frames`; publish exact-main and immutable SHA images, never deploy a Git checkout. Add non-root UID/GID, read-only root, private password file and explicit management/display origins.
- Installed Immich API version and deployment-specific host details are verified privately and not recorded in source. Validate on Unraid after publication and verify a healthy container and persistent data mount before real data entry. No change to other applications.
