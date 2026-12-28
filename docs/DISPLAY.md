# Display controls
Each frame has independent presentation settings. The dashboard's **Display appearance** section controls a local device clock/current date, capture date, named people, city/region/country, caption, overlay size, 12/24-hour clock, cut/crossfade/slide transition and its duration, and solid or blurred backdrop for contained photos. The existing unique URL, source selections and secret are unchanged by this upgrade. Capture date, names, place and description are opt-in; turn those off on shared displays. The clock uses the display's local time, so check the frame's timezone.

The frame player preloads an image and reuses the loaded element; a tiny canvas creates the backdrop without downloading the image again. A reduced-motion device uses cut. Mouse, touch and keyboard can reveal previous, pause/resume, next controls. The player checks availability and profile revision at least once every four seconds while holding or pausing a picture; offline, revoked or empty frames show a neutral state rather than displaying unrelated photos.

Photo details come from the existing read-only Immich key via `GET /assets/{id}`, only for a currently selected asset of the authorized display and only the enabled, allowlisted text fields. No precise coordinates, identifiers, source paths, owner records or provider credentials are sent in metadata. Missing/failed metadata does not block photo display. Current API support remains Immich 3.2+ and 4.x; check against the actual device and server. [Immich API docs](https://api.immich.app/).

Storage uses an additive `frame_display_options` table, separate from the prior frames and provider tables. Prior installations retain tokens, source selections and credentials. Older images ignore the additional table, and returning to this image restores the choices. Keep the normal private appdata backup before upgrading.

The dashboard shows a static saved-image preview; use Open display to test animation and backdrop at the intended aspect ratio. Test on the actual Frameo browser separately, including cold reboot, reconnect and the 60-second provider pool refresh.
## Age at capture

Under Edit → Look, opt in to **Age at capture** for one frame. Save before previewing newly enabled fields. The server uses the birthday supplied with a named, visible person on the authorized asset and the photo's local calendar date. It sends only formatted ages. People controls names separately. Enabling both age and capture date can give viewers an approximate birth month.

Missing birthdays, ambiguous names, unsupported provider responses, invalid dates and dates before birth produce no age. The first month reads “Under 1 month”. A month ending before the birth day counts its last day as the anniversary. No provider writes or additional permissions are requested.

A separate SQLite table stores the per-frame opt-in only. Back up the private data directory before release. Existing profiles default to off. Older builds may reject preferences added by the other roadmap features. Roll back with both the previous image and its matching data backup.
