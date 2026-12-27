# Family Frames

A self-hosted digital photo-frame application for Immich and Unraid, with a central settings dashboard and lightweight displays for devices such as Frameo.

**Status:** development foundation using synthetic artwork only. Not a production photo service. No Immich credentials are needed or accepted yet.

## Try the baseline

Requires Node.js 24 (no third-party packages).

```sh
npm test
npm start
```

Open http://127.0.0.1:8765/ to manage the sample profiles. Use the display links for each profile. Settings are stored in the ignored `data/` directory.

With Docker Compose:

```sh
docker compose up --build
```

The starter publishes only to localhost. Do not expose it to a LAN or the public internet until authentication, frame pairing, and private asset authorization are implemented. The Docker volume persists settings; do not delete it when rebuilding. This is not yet an Unraid production deployment.

## Project documentation

- [Architecture and milestones](docs/ARCHITECTURE.md)
- [Work queue and delivery conventions](AGENTS.md)
- [Privacy and public-repository rules](SECURITY.md)

Use GitHub issues and pull requests for development. Never put personal media, identifiers, credentials, or live server configuration into an issue, commit, or CI artifact.
