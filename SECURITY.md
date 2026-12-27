# Security and privacy

Family Frames is public source software, not a public family photo library.

- Actual Immich URL, restricted read-only API key, family person identifiers, pairing tokens, photos, caches, persistent databases, local configuration and deployment-specific logs belong only on the owner's private server.
- Never expose Immich keys to a browser or frame. All provider calls will pass through a server-side adapter; reject redirects and never forward credentials to another origin.
- Person filters determine slideshow selection, not authorization. Before real media support, enforce authorization for every display and media request; a frame may only fetch assets assigned to its own profile. An empty match must show a neutral screen, never widen the query to the full library.
- Use synthetic fixtures exclusively in repository tests, example configs, screenshots, issues, CI logs and artifacts. Keep admin endpoints authenticated and use secure configuration and protected transport for real deployments.
- The current demo only serves generated shapes and local settings and binds to localhost by default. It deliberately has no production authentication or real media; do not expose it externally.
- Report a security issue privately to the repository maintainer through GitHub's private vulnerability reporting if enabled; never post credentials or sensitive reports in public issues.
