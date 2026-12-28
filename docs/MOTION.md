# Short motion

Under **Edit → Timing**, enable muted short videos and Live Photos, then save. The editor preview and display use the saved selection. Gallery cards use stills to avoid simultaneous streaming. An eligible clip plays once for at most the slide duration or twelve seconds. Pausing, changing slides or losing the feed releases the video. A still loads first and remains on unsupported clients, paired slides, paused or pinned photos, reduced-motion displays and devices reporting fewer than three CPU cores.

Video search is optional and restricted to the same timeline, albums and people as images. The server considers up to ten short video results within the 60-item sample. A separate, short search timeout protects still playback. The client can request motion only by the selected asset. For Live Photos, the server rechecks a timeline parent and the same-owner, directly linked video. Immich may hide that linked component as part of pairing. Standalone hidden videos, trashed assets and arbitrary companion IDs are denied.

Playback requires a supported browser codec and a positive provider duration in milliseconds no greater than 12,000. The server caps MP4 and WebM responses at 12 MiB per request. No persistent video files or direct provider URLs are used. Unsupported containers, missing metadata or permissions, invalid media and rejected autoplay fall back to the thumbnail. Video requests use whole, bounded files. Range-only players may remain on the still.

Back up stopped data before upgrade. Restore matching database and image together on rollback. Before enabling for a household device, test muted playback, pause, rapid skips, sustained memory and bandwidth using a disposable library on the target hardware.
