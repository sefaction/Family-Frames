# Family Frames

A self-hosted digital photo-frame application for Immich and Unraid, with a central settings dashboard and lightweight displays for devices such as Frameo.

**Status:** development preview with synthetic artwork by default. The frame manager and optional authenticated Immich connection are under review; not yet a production photo service. Do not expose the demo to the network.

## Try the baseline

Requires Node.js 24 (no third-party packages).

```sh
npm test
npm start
```

Open http://127.0.0.1:8765/ to manage the sample profiles. Create or edit frames, then use each frame's unique display URL. Settings are stored in the ignored `data/` directory.

With Docker Compose:

```sh
docker compose up --build
```

The starter publishes only to localhost. The development GUI can connect to Immich using a private administrator password and read-only API key, but production transport, authorization and device acceptance need independent review before LAN or public exposure. The Docker volume persists settings; do not delete it when rebuilding. This is not yet an Unraid production deployment.

## Project documentation

- [Frame manager and connection setup](docs/FRAME_MANAGER.md)
- [Architecture and milestones](docs/ARCHITECTURE.md)
- [Work queue and delivery conventions](AGENTS.md)
- [Privacy and public-repository rules](SECURITY.md)

Use GitHub issues and pull requests for development. Never put personal media, identifiers, credentials, or live server configuration into an issue, commit, or CI artifact.

For Unraid deployments, see [Unraid installation and normal updates](docs/UNRAID.md).
