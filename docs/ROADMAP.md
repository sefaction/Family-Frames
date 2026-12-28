# Family Frames roadmap

## What to try first

Open an enabled frame in the dashboard. Use **Edit** for the frame's saved settings, **History** to manage specific photos, **Player** for the active display and **Pairing** for the private address. After upgrading, refresh any already open display once to load the new player.

| Where | What it controls | Guide |
| --- | --- | --- |
| Timing and History | Repeat prevention, balance, new discoveries and burst spacing | [Rotation](HISTORY.md) |
| Device and History | Remove a profile, hide or restore a photo | [Curation](SELECTION.md) |
| Photos | Day memories, birthday spotlight, group rules and one-time stories | [Stories](STORIES.md) |
| Look | Age at capture, clock, names, location and captions | [Metadata](DISPLAY.md) |
| Look and History | Focus points, portrait pairs, styling, contrast and motion | [Presentation](PRESENTATION.md) |
| Player, Timing and History | Player state, remote controls, sleep schedule, timed wake and pins | [Operations](PLAYER.md) |
| Look, Photos and Player | Events, weather, reminders and temporary messages | [Extras](EVENTS.md) |
| Timing | Muted short videos and Live Photos | [Media](MOTION.md) |

## Acceptance and release

Use synthetic fixtures in an isolated environment. Run the Node tests, gallery, playback and roadmap browser checks. Verify that a restored pre-upgrade database still works with its matching image. An approved merge, publication, installation and physical acceptance are separate steps.

Before relying on an updated player, try a disposable frame profile on representative hardware. Test cold boot with delayed Wi-Fi, reconnection and link revocation, manual and automatic advancement, long-running transitions, small-screen metadata, portrait pairs, pause and skip during muted video, and an overnight quiet period. Verify supported provider fields with a restricted test account. Offline retention remains disabled pending the checks in [Operations](PLAYER.md).
